#!/usr/bin/env python3
"""
Downloads profile pictures from Sleeper.
Idempotent — safe to re-run; always overwrites with fresh images.

For every team in data/teams.json with a sleeperUserId, saves up to
three images to data/avatars/:

  <teamId>.jpg          — the user's account avatar
  <teamId>_redraft.jpg  — team avatar set in the current redraft league
  <teamId>_dynasty.jpg  — team avatar set in the current dynasty league

Team avatars only exist when the user has set one for that league.
Current league IDs are resolved from data/leagueHistory.json (the
highest-year season per league with a sleeperLeagueId).

Never modifies teams.json — manually point each team's "logo" at
whichever variant you prefer.
"""

import json
import urllib.request
from pathlib import Path

PROJECT_ROOT = Path(__file__).parent.parent.parent
TEAMS_JSON = PROJECT_ROOT / "data" / "teams.json"
HISTORY_JSON = PROJECT_ROOT / "data" / "leagueHistory.json"
AVATARS_DIR = PROJECT_ROOT / "data" / "avatars"

LEAGUE_API = "https://api.sleeper.app/v1/league/"
AVATAR_BASE = "https://sleepercdn.com/avatars/"


def fetch_json(url):
    with urllib.request.urlopen(url) as resp:
        return json.loads(resp.read())


def current_league_ids():
    """Latest sleeperLeagueId per league from leagueHistory.json."""
    history = json.loads(HISTORY_JSON.read_text())
    latest = {}
    for season in history:
        if season.get("sleeperLeagueId"):
            key = season["league"]
            if key not in latest or season["year"] > latest[key][0]:
                latest[key] = (season["year"], season["sleeperLeagueId"])
    return {league: lid for league, (year, lid) in latest.items()}


def main():
    AVATARS_DIR.mkdir(parents=True, exist_ok=True)

    teams = json.loads(TEAMS_JSON.read_text())
    active = [t for t in teams if t.get("sleeperUserId")]

    # user_id -> {account avatar hash, per-league team avatar URL}
    league_users = {}
    for league, lid in current_league_ids().items():
        print(f"Fetching {league} league {lid}...")
        league_users[league] = {
            u["user_id"]: {
                "account": u.get("avatar"),
                "team": (u.get("metadata") or {}).get("avatar"),
            }
            for u in fetch_json(f"{LEAGUE_API}{lid}/users")
        }

    counts = {"account": 0, "redraft": 0, "dynasty": 0}
    for team in active:
        team_id, uid = team["id"], team["sleeperUserId"]
        entries = {lg: users[uid] for lg, users in league_users.items() if uid in users}
        if not entries:
            print(f"  [warn] {team_id}: not in any current league")
            continue

        account_hash = next((e["account"] for e in entries.values() if e["account"]), None)
        if account_hash:
            urllib.request.urlretrieve(AVATAR_BASE + account_hash, AVATARS_DIR / f"{team_id}.jpg")
            print(f"  {team_id}.jpg")
            counts["account"] += 1
        else:
            print(f"  [warn] {team_id}: no account avatar set")

        for league, entry in entries.items():
            if entry["team"]:
                urllib.request.urlretrieve(entry["team"], AVATARS_DIR / f"{team_id}_{league}.jpg")
                print(f"  {team_id}_{league}.jpg")
                counts[league] += 1
            else:
                print(f"  [skip] {team_id}: no {league} team avatar set")

    print(f"\nDownloaded to {AVATARS_DIR}/: "
          f"{counts['account']}/{len(active)} account, "
          f"{counts['redraft']} redraft, {counts['dynasty']} dynasty")


if __name__ == "__main__":
    main()
