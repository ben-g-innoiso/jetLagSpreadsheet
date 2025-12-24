// scripts/generatePlayerStats.js
// Generates: src/data/playerStats.generated.json
//
// Fetches weekly player stats from Sleeper API for all dynasty seasons
// Aggregates by year for year-over-year comparison
//
// Run:
//   node scripts/generatePlayerStats.js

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

function pathToFileUrl(p) {
  const resolved = path.resolve(p);
  return new URL(`file://${resolved}`);
}

async function main() {
  const projectRoot = process.cwd();

  // Load league IDs to get dynasty seasons
  const leagueIdsPath = path.join(projectRoot, "src", "data", "sleeperLeagueIds.js");
  const { sleeperLeagueIds } = await import(pathToFileUrl(leagueIdsPath));

  // Get dynasty seasons
  const dynastyYears = Object.keys(sleeperLeagueIds.dynasty || {})
    .map(Number)
    .sort((a, b) => a - b);

  console.log(`Dynasty seasons to fetch: ${dynastyYears.join(", ")}`);

  // Load rosters to get all dynasty player IDs
  const rostersPath = path.join(projectRoot, "src", "data", "rosters.generated.json");
  if (!fs.existsSync(rostersPath)) {
    throw new Error("rosters.generated.json not found. Run generateRosterData.js first.");
  }

  const rostersData = JSON.parse(fs.readFileSync(rostersPath, "utf-8"));

  // Collect all unique player IDs from dynasty rosters
  const dynastyPlayerIds = new Set();
  for (const season of rostersData.rosters) {
    if (season.leagueType !== "dynasty") continue;
    for (const roster of season.rosters) {
      if (roster.players) roster.players.forEach(id => dynastyPlayerIds.add(id));
      if (roster.starters) roster.starters.forEach(id => dynastyPlayerIds.add(id));
      if (roster.reserve) roster.reserve.forEach(id => dynastyPlayerIds.add(id));
      if (roster.taxi) roster.taxi.forEach(id => dynastyPlayerIds.add(id));
    }
  }

  console.log(`Found ${dynastyPlayerIds.size} unique dynasty players to track`);

  // Initialize output structure
  const output = {
    generatedAt: new Date().toISOString(),
    seasons: dynastyYears,
    players: {},
  };

  // Fetch stats for each season
  for (const year of dynastyYears) {
    console.log(`\nFetching ${year} season stats...`);

    // Track season totals per player
    const seasonStats = {};

    // Fetch weeks 1-18 (regular season + playoffs)
    for (let week = 1; week <= 18; week++) {
      try {
        console.log(`  Week ${week}...`);
        const weekStats = await getJson(`${BASE}/stats/nfl/regular/${year}/${week}`);

        if (!weekStats || Object.keys(weekStats).length === 0) {
          console.log(`    No data for week ${week}`);
          continue;
        }

        // Process stats for our players
        for (const playerId of dynastyPlayerIds) {
          const stats = weekStats[playerId];
          if (!stats) continue;

          // Initialize player if needed
          if (!seasonStats[playerId]) {
            seasonStats[playerId] = {
              gamesPlayed: 0,
              passingYards: 0,
              passingTDs: 0,
              passingAttempts: 0,
              passingCompletions: 0,
              interceptions: 0,
              rushingYards: 0,
              rushingTDs: 0,
              rushingAttempts: 0,
              receptions: 0,
              receivingYards: 0,
              receivingTDs: 0,
              targets: 0,
              fgMade: 0,
              fgAttempts: 0,
              xpMade: 0,
              xpAttempts: 0,
              fantasyPoints: { ppr: 0, halfPpr: 0, std: 0 },
              weeklyStats: [],
            };
          }

          const ps = seasonStats[playerId];

          // Check if player had meaningful stats this week (played)
          const hasStats = (stats.pass_att || 0) > 0 ||
                          (stats.rush_att || 0) > 0 ||
                          (stats.rec || 0) > 0 ||
                          (stats.fgm || 0) > 0 ||
                          (stats.xpm || 0) > 0;

          if (hasStats) {
            ps.gamesPlayed++;
          }

          // Aggregate passing stats
          ps.passingYards += stats.pass_yd || 0;
          ps.passingTDs += stats.pass_td || 0;
          ps.passingAttempts += stats.pass_att || 0;
          ps.passingCompletions += stats.pass_cmp || 0;
          ps.interceptions += stats.pass_int || 0;

          // Aggregate rushing stats
          ps.rushingYards += stats.rush_yd || 0;
          ps.rushingTDs += stats.rush_td || 0;
          ps.rushingAttempts += stats.rush_att || 0;

          // Aggregate receiving stats
          ps.receptions += stats.rec || 0;
          ps.receivingYards += stats.rec_yd || 0;
          ps.receivingTDs += stats.rec_td || 0;
          ps.targets += stats.rec_tgt || 0;

          // Aggregate kicking stats
          ps.fgMade += stats.fgm || 0;
          ps.fgAttempts += stats.fga || 0;
          ps.xpMade += stats.xpm || 0;
          ps.xpAttempts += stats.xpa || 0;

          // Aggregate fantasy points
          ps.fantasyPoints.ppr += stats.pts_ppr || 0;
          ps.fantasyPoints.halfPpr += stats.pts_half_ppr || 0;
          ps.fantasyPoints.std += stats.pts_std || 0;

          // Store weekly stats for detailed view
          if (hasStats || (stats.pts_ppr || 0) > 0) {
            ps.weeklyStats.push({
              week,
              pts_ppr: stats.pts_ppr || 0,
              pts_half_ppr: stats.pts_half_ppr || 0,
              pts_std: stats.pts_std || 0,
            });
          }
        }

        await sleep(100); // Rate limiting
      } catch (err) {
        console.log(`    Error fetching week ${week}: ${err.message}`);
      }
    }

    // Round fantasy points to 2 decimal places
    for (const playerId of Object.keys(seasonStats)) {
      const ps = seasonStats[playerId];
      ps.fantasyPoints.ppr = Math.round(ps.fantasyPoints.ppr * 100) / 100;
      ps.fantasyPoints.halfPpr = Math.round(ps.fantasyPoints.halfPpr * 100) / 100;
      ps.fantasyPoints.std = Math.round(ps.fantasyPoints.std * 100) / 100;

      // Sort weekly stats by week
      ps.weeklyStats.sort((a, b) => a.week - b.week);

      // Initialize player in output if needed
      if (!output.players[playerId]) {
        output.players[playerId] = { seasons: {} };
      }

      // Only store if player had any stats this year
      if (ps.gamesPlayed > 0 || ps.fantasyPoints.ppr > 0) {
        output.players[playerId].seasons[year] = ps;
      }
    }

    const playersWithStats = Object.keys(seasonStats).filter(
      id => seasonStats[id].gamesPlayed > 0 || seasonStats[id].fantasyPoints.ppr > 0
    ).length;
    console.log(`  Collected stats for ${playersWithStats} players`);
  }

  // Clean up players with no stats across all seasons
  for (const playerId of Object.keys(output.players)) {
    if (Object.keys(output.players[playerId].seasons).length === 0) {
      delete output.players[playerId];
    }
  }

  // Write output
  const outPath = path.join(projectRoot, "src", "data", "playerStats.generated.json");
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2), "utf-8");

  console.log(`\n✅ Wrote: ${outPath}`);
  console.log(`   Players tracked: ${Object.keys(output.players).length}`);
  console.log(`   Seasons: ${dynastyYears.join(", ")}`);
}

main().catch((err) => {
  console.error("❌ Failed:", err);
  process.exit(1);
});
