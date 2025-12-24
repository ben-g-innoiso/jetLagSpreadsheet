// scripts/generateRosterData.js
// Generates: src/data/rosters.generated.json
//
// What it does:
// - loops through sleeperLeagueIds (dynasty + redraft, by year)
// - fetches rosters from Sleeper API
// - maps roster owner_id -> your teams.json id via sleeperUserMap
// - includes player IDs with positions for display
// - tracks traded draft picks for future pick ownership
//
// Run:
//   node scripts/generateRosterData.js

import fs from "node:fs";
import path from "node:path";

const BASE = "https://api.sleeper.app/v1";

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

// Node helper for converting file path -> file:// URL for dynamic import
function pathToFileUrl(p) {
  const resolved = path.resolve(p);
  const url = new URL(`file://${resolved}`);
  return url;
}

async function main() {
  const projectRoot = process.cwd();

  const leagueIdsPath = path.join(projectRoot, "src", "data", "sleeperLeagueIds.js");
  const userMapPath = path.join(projectRoot, "src", "data", "sleeperUserMap.js");
  const teamsPath = path.join(projectRoot, "src", "data", "teams.json");

  // Dynamic import local ES modules
  const { sleeperLeagueIds } = await import(pathToFileUrl(leagueIdsPath));
  const { sleeperUserMap } = await import(pathToFileUrl(userMapPath));

  const teams = JSON.parse(fs.readFileSync(teamsPath, "utf-8"));
  const teamsById = new Map(teams.map((t) => [t.id, t]));

  const output = {
    generatedAt: new Date().toISOString(),
    rosters: [],
  };

  const leagueTypes = Object.keys(sleeperLeagueIds);

  for (const leagueType of leagueTypes) {
    const yearsObj = sleeperLeagueIds[leagueType] || {};
    const years = Object.keys(yearsObj).map(Number).sort((a, b) => a - b);

    for (const year of years) {
      const leagueId = yearsObj[year];
      if (!leagueId) continue;

      console.log(`Fetching rosters for ${leagueType} ${year} (leagueId=${leagueId})...`);

      const [rosters, users, league] = await Promise.all([
        getJson(`${BASE}/league/${leagueId}/rosters`),
        getJson(`${BASE}/league/${leagueId}/users`),
        getJson(`${BASE}/league/${leagueId}`),
      ]);

      const usersById = new Map(users.map((u) => [String(u.user_id), u]));

      // Build roster entries
      const rosterEntries = rosters.map((r) => {
        const ownerId = String(r.owner_id);
        const mappedTeamId = sleeperUserMap?.[leagueType]?.[ownerId] || null;
        const owner = usersById.get(ownerId);

        // Get roster slot configuration from league settings
        const rosterPositions = league?.roster_positions || [];

        return {
          teamId: mappedTeamId || `UNMAPPED_${ownerId}`,
          ownerName: owner?.display_name || null,
          rosterId: r.roster_id,
          players: r.players || [],
          starters: r.starters || [],
          reserve: r.reserve || [], // IR players
          taxi: r.taxi || [], // Taxi squad (dynasty)
        };
      });

      output.rosters.push({
        leagueType,
        year,
        leagueId: String(leagueId),
        rosterPositions: league?.roster_positions || [],
        rosters: rosterEntries,
      });
    }
  }

  // Also fetch traded draft picks to track future pick ownership
  // This reads from transactions.generated.json
  const transactionsPath = path.join(projectRoot, "src", "data", "transactions.generated.json");
  let tradedPicks = [];

  if (fs.existsSync(transactionsPath)) {
    const transactionsData = JSON.parse(fs.readFileSync(transactionsPath, "utf-8"));
    // Extract all draft picks from trades
    tradedPicks = transactionsData.trades
      .filter(t => t.draftPicks && t.draftPicks.length > 0)
      .flatMap(t => t.draftPicks.map(pick => ({
        ...pick,
        leagueType: t.leagueType,
        tradeYear: t.year,
        tradeWeek: t.week,
      })));
  }

  output.tradedPicks = tradedPicks;

  // Write output
  const outPath = path.join(projectRoot, "src", "data", "rosters.generated.json");
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2), "utf-8");

  console.log(`\n✅ Wrote: ${outPath}`);
  console.log(`   - ${output.rosters.length} season rosters`);
  console.log(`   - ${tradedPicks.length} traded draft picks tracked`);
}

main().catch((err) => {
  console.error("❌ Failed:", err);
  process.exit(1);
});
