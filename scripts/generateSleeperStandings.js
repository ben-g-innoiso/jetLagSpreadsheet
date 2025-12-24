// scripts/generateSleeperStandings.js
// Generates: src/data/sleeperStandings.generated.json
//
// What it does:
// - loops through sleeperLeagueIds (dynasty + redraft, by year)
// - fetches league + rosters + users from Sleeper API
// - maps roster owner_id -> your teams.json id via sleeperUserMap
// - outputs a normalized JSON you can merge/use in the UI
//
// Run:
//   node scripts/generateSleeperStandings.js

import fs from "node:fs";
import path from "node:path";

const BASE = "https://api.sleeper.app/v1";

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

function safeNum(n, fallback = 0) {
  const x = Number(n);
  return Number.isFinite(x) ? x : fallback;
}

// Sleeper often stores points as { fpts, fpts_decimal } where total = fpts + fpts_decimal/100
function calcPoints(settings) {
  const fpts = safeNum(settings?.fpts, 0);
  const dec = safeNum(settings?.fpts_decimal, 0);
  return Math.round((fpts + dec / 100) * 100) / 100; // 2 decimals
}

function getTeamName(teamsById, teamId, leagueType) {
  const t = teamsById.get(teamId);
  if (!t) return teamId;
  if (leagueType === "dynasty") return t.dynastyName || t.owner || teamId;
  return t.redraftName || t.owner || teamId;
}

function rankByWinsThenPoints(rows) {
  // Higher wins first, then higher points
  const sorted = [...rows].sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.points !== a.points) return b.points - a.points;
    return a.teamId.localeCompare(b.teamId);
  });

  // Add place 1..N
  return sorted.map((r, i) => ({ ...r, place: i + 1 }));
}

async function main() {
  // Load your local data files directly from disk (so node can run this)
  const projectRoot = process.cwd();

  const leagueIdsPath = path.join(projectRoot, "src", "data", "sleeperLeagueIds.js");
  const userMapPath = path.join(projectRoot, "src", "data", "sleeperUserMap.js");
  const teamsPath = path.join(projectRoot, "src", "data", "teams.json");

  // Dynamic import local ES modules (works because your project is "type": "module")
  const { sleeperLeagueIds } = await import(pathToFileUrl(leagueIdsPath));
  const { sleeperUserMap } = await import(pathToFileUrl(userMapPath));

  const teams = JSON.parse(fs.readFileSync(teamsPath, "utf-8"));
  const teamsById = new Map(teams.map((t) => [t.id, t]));

  const output = {
    generatedAt: new Date().toISOString(),
    seasons: [],
  };

  const leagueTypes = Object.keys(sleeperLeagueIds);

  for (const leagueType of leagueTypes) {
    const yearsObj = sleeperLeagueIds[leagueType] || {};
    const years = Object.keys(yearsObj).map(Number).sort((a, b) => a - b);

    for (const year of years) {
      const leagueId = yearsObj[year];
      if (!leagueId) continue;

      console.log(`Fetching ${leagueType} ${year} (leagueId=${leagueId})...`);

      const [league, rosters, users] = await Promise.all([
        getJson(`${BASE}/league/${leagueId}`),
        getJson(`${BASE}/league/${leagueId}/rosters`),
        getJson(`${BASE}/league/${leagueId}/users`),
      ]);

      const usersById = new Map(users.map((u) => [String(u.user_id), u]));

      // Build rows (one per roster)
      const rows = rosters.map((r) => {
        const ownerId = String(r.owner_id);
        const mappedTeamId =
          sleeperUserMap?.[leagueType]?.[ownerId] || null;

        const owner = usersById.get(ownerId);

        const wins = safeNum(r.settings?.wins, 0);
        const losses = safeNum(r.settings?.losses, 0);
        const ties = safeNum(r.settings?.ties, 0);
        const points = calcPoints(r.settings);

        return {
          teamId: mappedTeamId || `UNMAPPED_${ownerId}`,
          teamName: mappedTeamId
            ? getTeamName(teamsById, mappedTeamId, leagueType)
            : (owner?.display_name || `UNMAPPED_${ownerId}`),
          ownerId,
          ownerName: owner?.display_name || null,
          wins,
          losses,
          ties,
          points,
        };
      });

      // rank them (regular season-ish ranking)
      const ranked = rankByWinsThenPoints(rows);

      // Collect unmapped
      const unmapped = ranked.filter((r) => r.teamId.startsWith("UNMAPPED_"));

      output.seasons.push({
        leagueType,          // "dynasty" | "redraft"
        year,               // 2022...
        leagueId: String(leagueId),
        leagueName: league?.name || null,
        season: league?.season || String(year),
        totalRosters: league?.total_rosters ?? ranked.length,
        results: ranked,
        unmappedCount: unmapped.length,
        unmapped, // keep detail so you can fix mapping if needed
      });

      if (unmapped.length) {
        console.warn(
          `⚠️  ${leagueType} ${year}: ${unmapped.length} unmapped owner(s). Check output file.`
        );
      }
    }
  }

  // Write to src/data so your app can import it
  const outPath = path.join(projectRoot, "src", "data", "sleeperStandings.generated.json");
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2), "utf-8");

  console.log(`\n✅ Wrote: ${outPath}`);
}

// Node helper for converting file path -> file:// URL for dynamic import
function pathToFileUrl(p) {
  const resolved = path.resolve(p);
  const url = new URL(`file://${resolved}`);
  return url;
}

main().catch((err) => {
  console.error("❌ Failed:", err);
  process.exit(1);
});
