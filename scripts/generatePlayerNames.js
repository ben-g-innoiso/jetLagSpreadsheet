// scripts/generatePlayerNames.js
// Generates a mapping of player IDs to names for all players in transactions and rosters

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SLEEPER_PLAYERS_URL = 'https://api.sleeper.app/v1/players/nfl';

async function generatePlayerNames() {
  // Collect all unique player IDs from trades
  const playerIds = new Set();

  // Load transactions data
  console.log('Loading transactions data...');
  const transactionsPath = path.join(__dirname, '../src/data/transactions.generated.json');
  if (fs.existsSync(transactionsPath)) {
    const transactions = JSON.parse(fs.readFileSync(transactionsPath, 'utf8'));

    for (const trade of transactions.trades) {
      if (trade.adds) {
        for (const players of Object.values(trade.adds)) {
          players.forEach(id => playerIds.add(id));
        }
      }
      if (trade.drops) {
        for (const players of Object.values(trade.drops)) {
          players.forEach(id => playerIds.add(id));
        }
      }
    }

    // Also collect from waivers
    for (const waiver of transactions.waivers) {
      if (waiver.added) waiver.added.forEach(id => playerIds.add(id));
      if (waiver.dropped) waiver.dropped.forEach(id => playerIds.add(id));
    }
  }

  // Load roster data and collect all player IDs
  console.log('Loading roster data...');
  const rostersPath = path.join(__dirname, '../src/data/rosters.generated.json');
  if (fs.existsSync(rostersPath)) {
    const rostersData = JSON.parse(fs.readFileSync(rostersPath, 'utf8'));

    for (const season of rostersData.rosters) {
      for (const roster of season.rosters) {
        // Add all players from each roster
        if (roster.players) roster.players.forEach(id => playerIds.add(id));
        if (roster.starters) roster.starters.forEach(id => playerIds.add(id));
        if (roster.reserve) roster.reserve.forEach(id => playerIds.add(id));
        if (roster.taxi) roster.taxi.forEach(id => playerIds.add(id));
      }
    }
  }

  console.log(`Found ${playerIds.size} unique player IDs`);
  console.log('Fetching player data from Sleeper API...');

  const response = await fetch(SLEEPER_PLAYERS_URL);
  if (!response.ok) throw new Error(`Failed to fetch players: ${response.status}`);
  const allPlayers = await response.json();

  console.log(`Loaded ${Object.keys(allPlayers).length} players from Sleeper`);

  // Create mapping for only the players we need
  const playerNames = {};
  let found = 0;
  let notFound = 0;

  for (const playerId of playerIds) {
    const player = allPlayers[playerId];
    if (player) {
      playerNames[playerId] = {
        name: player.full_name || `${player.first_name} ${player.last_name}`,
        position: player.position || 'Unknown',
        team: player.team || 'FA',
        birthdate: player.birth_date || null,
        age: player.age || null,
      };
      found++;
    } else {
      // Could be a draft pick ID or removed player
      playerNames[playerId] = {
        name: `Player #${playerId}`,
        position: 'Unknown',
        team: 'Unknown',
        birthdate: null,
        age: null,
      };
      notFound++;
    }
  }

  console.log(`Matched ${found} players, ${notFound} not found`);

  // Write output
  const outputPath = path.join(__dirname, '../src/data/playerNames.generated.json');
  fs.writeFileSync(outputPath, JSON.stringify({
    generatedAt: new Date().toISOString(),
    playerCount: Object.keys(playerNames).length,
    players: playerNames,
  }, null, 2));

  console.log(`\nGenerated: ${outputPath}`);
}

generatePlayerNames().catch(console.error);
