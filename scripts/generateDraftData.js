// scripts/generateDraftData.js
// Generates: src/data/drafts.generated.json
//
// Fetches draft picks and results from Sleeper API
// Includes player names when available
//
// Run:
//   node scripts/generateDraftData.js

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

// Cache for player data (large file, fetch once)
let playerCache = null;

async function getPlayers() {
  if (playerCache) return playerCache;

  console.log("Fetching player database (this may take a moment)...");
  const players = await getJson(`${BASE}/players/nfl`);
  playerCache = players;
  console.log(`  Loaded ${Object.keys(players).length} players`);
  return players;
}

async function main() {
  const projectRoot = process.cwd();

  const leagueIdsPath = path.join(projectRoot, "src", "data", "sleeperLeagueIds.js");
  const userMapPath = path.join(projectRoot, "src", "data", "sleeperUserMap.js");

  const { sleeperLeagueIds } = await import(pathToFileUrl(leagueIdsPath));
  const { sleeperUserMap } = await import(pathToFileUrl(userMapPath));

  // Fetch player database for name lookups
  const players = await getPlayers();

  const output = {
    generatedAt: new Date().toISOString(),
    drafts: [],
    summary: {
      totalDrafts: 0,
      totalPicks: 0,
      picksByOwner: {},
    },
  };

  const leagueTypes = Object.keys(sleeperLeagueIds);

  for (const leagueType of leagueTypes) {
    const yearsObj = sleeperLeagueIds[leagueType] || {};
    const years = Object.keys(yearsObj).map(Number).sort((a, b) => a - b);

    for (const year of years) {
      const leagueId = yearsObj[year];
      if (!leagueId) continue;

      console.log(`Fetching draft for ${leagueType} ${year}...`);

      try {
        // Get roster mapping
        const rosters = await getJson(`${BASE}/league/${leagueId}/rosters`);
        const rosterToTeam = {};
        const userToTeam = {};

        for (const roster of rosters) {
          const ownerId = String(roster.owner_id);
          const teamId = sleeperUserMap?.[leagueType]?.[ownerId] || `UNMAPPED_${ownerId}`;
          rosterToTeam[roster.roster_id] = teamId;
          userToTeam[ownerId] = teamId;
        }

        // Get drafts (returns array of draft IDs)
        const drafts = await getJson(`${BASE}/league/${leagueId}/drafts`);

        if (!drafts || drafts.length === 0) {
          console.log(`  No drafts found`);
          continue;
        }

        for (const draftMeta of drafts) {
          const draftId = draftMeta.draft_id;

          // Get draft picks
          const picks = await getJson(`${BASE}/draft/${draftId}/picks`);

          if (!picks || picks.length === 0) {
            console.log(`  Draft ${draftId}: No picks`);
            continue;
          }

          const processedPicks = picks.map(pick => {
            const player = players[pick.player_id];
            const teamId = userToTeam[String(pick.picked_by)] ||
                          rosterToTeam[pick.roster_id] ||
                          `UNKNOWN_${pick.picked_by}`;

            return {
              round: pick.round,
              pickNumber: pick.pick_no,
              slotInRound: pick.draft_slot,
              teamId,
              playerId: pick.player_id,
              playerName: player ? `${player.first_name} ${player.last_name}` : null,
              position: player?.position || null,
              team: player?.team || null,
              metadata: pick.metadata || {},
            };
          });

          // Sort by pick number
          processedPicks.sort((a, b) => a.pickNumber - b.pickNumber);

          const draftRecord = {
            leagueType,
            year,
            draftId,
            type: draftMeta.type || "snake",
            status: draftMeta.status || "complete",
            rounds: draftMeta.settings?.rounds || Math.max(...processedPicks.map(p => p.round)),
            totalPicks: processedPicks.length,
            picks: processedPicks,
          };

          output.drafts.push(draftRecord);
          output.summary.totalDrafts++;
          output.summary.totalPicks += processedPicks.length;

          // Track picks by owner
          for (const pick of processedPicks) {
            output.summary.picksByOwner[pick.teamId] =
              (output.summary.picksByOwner[pick.teamId] || 0) + 1;
          }

          console.log(`  ✓ Draft ${draftId}: ${processedPicks.length} picks, ${draftRecord.rounds} rounds`);

          await sleep(100);
        }
      } catch (err) {
        console.warn(`  Error: ${err.message}`);
      }
    }
  }

  // Sort drafts by year descending
  output.drafts.sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    return a.leagueType.localeCompare(b.leagueType);
  });

  // Write output
  const outPath = path.join(projectRoot, "src", "data", "drafts.generated.json");
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2), "utf-8");

  console.log(`\n✅ Wrote: ${outPath}`);
  console.log(`   Total: ${output.summary.totalDrafts} drafts, ${output.summary.totalPicks} picks`);
}

main().catch((err) => {
  console.error("❌ Failed:", err);
  process.exit(1);
});
