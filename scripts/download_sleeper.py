#!/usr/bin/env python3
"""
Fetches user data and avatars from both Sleeper leagues.
Idempotent — safe to re-run; always overwrites with fresh data.

Outputs:
  scripts/sleeper_users.json  — user metadata (names, team names per league)
  data/avatars/<name>.jpg     — profile pictures
"""

import json
import os
import urllib.request
from pathlib import Path

LEAGUE_IDS = [
    "1185776106366210048",
    "1312482000380108800",
]

SCRIPT_DIR = Path(__file__).parent
PROJECT_ROOT = SCRIPT_DIR.parent
AVATARS_DIR = PROJECT_ROOT / "data" / "avatars"
OUTPUT_JSON = SCRIPT_DIR / "sleeper_users.json"

AVATAR_BASE = "https://sleepercdn.com/avatars/"


def fetch_json(url):
    with urllib.request.urlopen(url) as resp:
        return json.loads(resp.read())


def download_avatar(avatar_id, metadata_avatar, display_name):
    filename = AVATARS_DIR / f"{display_name}.jpg"

    # Determine URL: prefer the CDN hash, fall back to metadata direct URL
    if avatar_id:
        url = AVATAR_BASE + avatar_id
    elif metadata_avatar:
        url = metadata_avatar
    else:
        return None

    try:
        urllib.request.urlretrieve(url, filename)
        return f"avatars/{display_name}.jpg"
    except Exception as e:
        print(f"  [warn] Could not download avatar for {display_name}: {e}")
        return None


def main():
    AVATARS_DIR.mkdir(parents=True, exist_ok=True)

    # Collect users from all leagues, keyed by user_id
    users_by_id = {}

    for league_id in LEAGUE_IDS:
        url = f"https://api.sleeper.app/v1/league/{league_id}/users"
        print(f"Fetching league {league_id}...")
        league_users = fetch_json(url)

        for user in league_users:
            uid = user["user_id"]
            team_name = (user.get("metadata") or {}).get("team_name", "")

            if uid not in users_by_id:
                users_by_id[uid] = {
                    "user_id": uid,
                    "username": user.get("username", ""),
                    "display_name": user.get("display_name", ""),
                    "avatar_id": user.get("avatar", ""),
                    "avatar_file": None,
                    "leagues": {},
                }

            users_by_id[uid]["leagues"][league_id] = {"team_name": team_name}

    print(f"\nFound {len(users_by_id)} unique users across both leagues.\n")

    # Download avatars
    for uid, user in users_by_id.items():
        display_name = user["display_name"] or user["username"] or uid
        metadata_avatar = None  # not stored separately; only avatar_id matters here
        print(f"Downloading avatar for {display_name}...")
        avatar_file = download_avatar(user["avatar_id"], metadata_avatar, display_name)
        user["avatar_file"] = avatar_file

    # Write JSON
    user_list = sorted(users_by_id.values(), key=lambda u: u["display_name"].lower())
    OUTPUT_JSON.write_text(json.dumps(user_list, indent=2))
    print(f"\nWrote {OUTPUT_JSON}")

    downloaded = sum(1 for u in user_list if u["avatar_file"])
    print(f"Downloaded {downloaded}/{len(user_list)} avatars to {AVATARS_DIR}/")


if __name__ == "__main__":
    main()
