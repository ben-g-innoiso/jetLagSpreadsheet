// scripts/generateTransactionData.js
// Generates: src/data/transactions.generated.json
//
// Fetches all trades and waiver moves from Sleeper API
// Separates into trades[] and waivers[] arrays
//
// Run:
//   node scripts/generateTransactionData.js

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

  const leagueIdsPath = path.join(projectRoot, "src", "data", "sleeperLeagueIds.js");
  const userMapPath = path.join(projectRoot, "src", "data", "sleeperUserMap.js");

  const { sleeperLeagueIds } = await import(pathToFileUrl(leagueIdsPath));
  const { sleeperUserMap } = await import(pathToFileUrl(userMapPath));

  const output = {
    generatedAt: new Date().toISOString(),
    trades: [],
    waivers: [],
    summary: {
      totalTrades: 0,
      totalWaivers: 0,
      tradesByOwner: {},
      waiversByOwner: {},
    },
  };

  const leagueTypes = Object.keys(sleeperLeagueIds);

  for (const leagueType of leagueTypes) {
    const yearsObj = sleeperLeagueIds[leagueType] || {};
    const years = Object.keys(yearsObj).map(Number).sort((a, b) => a - b);

    for (const year of years) {
      const leagueId = yearsObj[year];
      if (!leagueId) continue;

      console.log(`Fetching transactions for ${leagueType} ${year}...`);

      // Get roster mapping
      const rosters = await getJson(`${BASE}/league/${leagueId}/rosters`);
      const rosterToTeam = {};

      for (const roster of rosters) {
        const ownerId = String(roster.owner_id);
        const teamId = sleeperUserMap?.[leagueType]?.[ownerId] || `UNMAPPED_${ownerId}`;
        rosterToTeam[roster.roster_id] = teamId;
      }

      // Get league info
      const league = await getJson(`${BASE}/league/${leagueId}`);
      const totalWeeks = 18; // Fetch all weeks to catch offseason trades

      let seasonTrades = 0;
      let seasonWaivers = 0;

      // Fetch transactions for each week
      for (let week = 1; week <= totalWeeks; week++) {
        try {
          const transactions = await getJson(`${BASE}/league/${leagueId}/transactions/${week}`);

          for (const tx of transactions) {
            if (tx.status !== "complete") continue;

            if (tx.type === "trade") {
              const trade = processTrade(tx, rosterToTeam, leagueType, year, week);
              if (trade) {
                output.trades.push(trade);
                seasonTrades++;

                // Update summary
                for (const party of trade.parties) {
                  output.summary.tradesByOwner[party] = (output.summary.tradesByOwner[party] || 0) + 1;
                }
              }
            } else if (tx.type === "waiver" || tx.type === "free_agent") {
              const waiver = processWaiver(tx, rosterToTeam, leagueType, year, week);
              if (waiver) {
                output.waivers.push(waiver);
                seasonWaivers++;

                // Update summary
                output.summary.waiversByOwner[waiver.teamId] =
                  (output.summary.waiversByOwner[waiver.teamId] || 0) + 1;
              }
            }
          }

          await sleep(50);
        } catch (err) {
          // Week might not exist for some leagues
          if (!err.message.includes("404")) {
            console.warn(`  Week ${week} error: ${err.message}`);
          }
        }
      }

      console.log(`  ✓ ${seasonTrades} trades, ${seasonWaivers} waiver moves`);
    }
  }

  // Sort trades by timestamp (newest first)
  output.trades.sort((a, b) => b.timestamp - a.timestamp);
  output.waivers.sort((a, b) => b.timestamp - a.timestamp);

  // Update totals
  output.summary.totalTrades = output.trades.length;
  output.summary.totalWaivers = output.waivers.length;

  // Write output
  const outPath = path.join(projectRoot, "src", "data", "transactions.generated.json");
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2), "utf-8");

  console.log(`\n✅ Wrote: ${outPath}`);
  console.log(`   Total: ${output.summary.totalTrades} trades, ${output.summary.totalWaivers} waivers`);
}

function processTrade(tx, rosterToTeam, leagueType, year, week) {
  const parties = [...new Set(tx.roster_ids.map(id => rosterToTeam[id]))];

  if (parties.length < 2) return null;

  // Build adds/drops by team
  const adds = {};
  const drops = {};

  if (tx.adds) {
    for (const [playerId, rosterId] of Object.entries(tx.adds)) {
      const teamId = rosterToTeam[rosterId];
      if (!adds[teamId]) adds[teamId] = [];
      adds[teamId].push(playerId);
    }
  }

  if (tx.drops) {
    for (const [playerId, rosterId] of Object.entries(tx.drops)) {
      const teamId = rosterToTeam[rosterId];
      if (!drops[teamId]) drops[teamId] = [];
      drops[teamId].push(playerId);
    }
  }

  // Process draft picks (dynasty)
  const draftPicks = (tx.draft_picks || []).map(pick => ({
    season: pick.season,
    round: pick.round,
    fromTeamId: rosterToTeam[pick.roster_id] || `ROSTER_${pick.roster_id}`,
    toTeamId: rosterToTeam[pick.owner_id] || `OWNER_${pick.owner_id}`,
    originalOwner: rosterToTeam[pick.previous_owner_id] || null,
  }));

  return {
    leagueType,
    year,
    week,
    timestamp: tx.created || Date.now(),
    transactionId: tx.transaction_id,
    parties,
    adds,
    drops,
    draftPicks,
  };
}

function processWaiver(tx, rosterToTeam, leagueType, year, week) {
  const rosterId = tx.roster_ids?.[0];
  if (!rosterId) return null;

  const teamId = rosterToTeam[rosterId];

  const added = tx.adds ? Object.keys(tx.adds) : [];
  const dropped = tx.drops ? Object.keys(tx.drops) : [];

  if (added.length === 0 && dropped.length === 0) return null;

  return {
    leagueType,
    year,
    week,
    timestamp: tx.created || Date.now(),
    transactionId: tx.transaction_id,
    teamId,
    type: tx.type, // "waiver" or "free_agent"
    added,
    dropped,
  };
}

main().catch((err) => {
  console.error("❌ Failed:", err);
  process.exit(1);
});
