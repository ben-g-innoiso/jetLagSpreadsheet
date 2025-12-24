// scripts/generateMatchupData.js
// Generates: src/data/matchups.generated.json
//
// Fetches all weekly matchups from Sleeper API for all leagues/years
// Maps roster_ids to teamIds using sleeperUserMap
//
// Run:
//   node scripts/generateMatchupData.js

import fs from "node:fs";
import path from "node:path";

const BASE = "https://api.sleeper.app/v1";

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Convert file path to file:// URL for dynamic import
function pathToFileUrl(p) {
  const resolved = path.resolve(p);
  return new URL(`file://${resolved}`);
}

async function main() {
  const projectRoot = process.cwd();

  // Load config files
  const leagueIdsPath = path.join(projectRoot, "src", "data", "sleeperLeagueIds.js");
  const userMapPath = path.join(projectRoot, "src", "data", "sleeperUserMap.js");

  const { sleeperLeagueIds } = await import(pathToFileUrl(leagueIdsPath));
  const { sleeperUserMap } = await import(pathToFileUrl(userMapPath));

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

      console.log(`Fetching matchups for ${leagueType} ${year}...`);

      // First get rosters to map roster_id -> owner_id -> teamId
      const rosters = await getJson(`${BASE}/league/${leagueId}/rosters`);
      const rosterToTeam = {};

      for (const roster of rosters) {
        const ownerId = String(roster.owner_id);
        const teamId = sleeperUserMap?.[leagueType]?.[ownerId] || `UNMAPPED_${ownerId}`;
        rosterToTeam[roster.roster_id] = teamId;
      }

      // Get league info for number of regular season weeks
      const league = await getJson(`${BASE}/league/${leagueId}`);
      const playoffStart = league?.settings?.playoff_week_start || 15;
      const regularSeasonWeeks = playoffStart - 1;

      const weeks = [];

      // Fetch each week's matchups
      for (let week = 1; week <= regularSeasonWeeks; week++) {
        try {
          const matchupsRaw = await getJson(`${BASE}/league/${leagueId}/matchups/${week}`);

          // Group by matchup_id
          const matchupGroups = {};
          for (const m of matchupsRaw) {
            const mid = m.matchup_id;
            if (!matchupGroups[mid]) matchupGroups[mid] = [];
            matchupGroups[mid].push({
              teamId: rosterToTeam[m.roster_id] || `ROSTER_${m.roster_id}`,
              rosterId: m.roster_id,
              points: m.points || 0,
              startersPoints: m.starters_points || [],
            });
          }

          // Convert to matchup pairs
          const matchups = Object.entries(matchupGroups)
            .filter(([_, teams]) => teams.length === 2)
            .map(([matchupId, teams]) => {
              const [team1, team2] = teams.sort((a, b) =>
                a.teamId.localeCompare(b.teamId)
              );
              return {
                matchup_id: Number(matchupId),
                team1: {
                  teamId: team1.teamId,
                  points: team1.points,
                },
                team2: {
                  teamId: team2.teamId,
                  points: team2.points,
                },
                winner: team1.points > team2.points ? team1.teamId :
                        team2.points > team1.points ? team2.teamId : "tie",
              };
            });

          weeks.push({ week, matchups });

          // Small delay to avoid rate limiting
          await sleep(50);
        } catch (err) {
          console.warn(`  Week ${week} failed: ${err.message}`);
          weeks.push({ week, matchups: [], error: err.message });
        }
      }

      // Calculate some aggregate stats
      const totalMatchups = weeks.reduce((sum, w) => sum + w.matchups.length, 0);
      const h2hSummary = buildH2HSummary(weeks);

      output.seasons.push({
        leagueType,
        year,
        leagueId: String(leagueId),
        regularSeasonWeeks,
        totalMatchups,
        weeks,
        h2hSummary,
      });

      console.log(`  ✓ ${regularSeasonWeeks} weeks, ${totalMatchups} matchups`);
    }
  }

  // Write output
  const outPath = path.join(projectRoot, "src", "data", "matchups.generated.json");
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2), "utf-8");

  console.log(`\n✅ Wrote: ${outPath}`);
}

// Build head-to-head summary for quick lookups
function buildH2HSummary(weeks) {
  const h2h = {};

  for (const week of weeks) {
    for (const matchup of week.matchups) {
      const { team1, team2, winner } = matchup;
      const t1 = team1.teamId;
      const t2 = team2.teamId;

      // Initialize records if needed
      if (!h2h[t1]) h2h[t1] = {};
      if (!h2h[t2]) h2h[t2] = {};
      if (!h2h[t1][t2]) h2h[t1][t2] = { wins: 0, losses: 0, ties: 0, ptsFor: 0, ptsAgainst: 0 };
      if (!h2h[t2][t1]) h2h[t2][t1] = { wins: 0, losses: 0, ties: 0, ptsFor: 0, ptsAgainst: 0 };

      // Update records
      if (winner === t1) {
        h2h[t1][t2].wins++;
        h2h[t2][t1].losses++;
      } else if (winner === t2) {
        h2h[t2][t1].wins++;
        h2h[t1][t2].losses++;
      } else {
        h2h[t1][t2].ties++;
        h2h[t2][t1].ties++;
      }

      // Track points
      h2h[t1][t2].ptsFor += team1.points;
      h2h[t1][t2].ptsAgainst += team2.points;
      h2h[t2][t1].ptsFor += team2.points;
      h2h[t2][t1].ptsAgainst += team1.points;
    }
  }

  return h2h;
}

main().catch((err) => {
  console.error("❌ Failed:", err);
  process.exit(1);
});
