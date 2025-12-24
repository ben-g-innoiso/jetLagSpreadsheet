# API Patterns

Guide to using the Sleeper API and the data layer in this codebase.

## Sleeper API Overview

Base URL: `https://api.sleeper.app/v1`

All endpoints are public and require no authentication. Rate limits are generous but avoid hammering the API in loops.

### Available Endpoints

| Endpoint | Function in `sleeper.js` | Description |
|----------|-------------------------|-------------|
| `/league/{id}` | `getLeague(id)` | League metadata |
| `/league/{id}/users` | `getUsers(id)` | All users in league |
| `/league/{id}/rosters` | `getRosters(id)` | Roster standings/points |
| `/league/{id}/matchups/{week}` | `getMatchups(id, week)` | Weekly matchups |
| `/league/{id}/transactions/{week}` | `getTransactions(id, week)` | Trades/waivers |
| `/league/{id}/drafts` | `getDraft(id)` | Draft info |
| `/league/{id}/traded_picks` | `getDraftPicks(id)` | Traded picks |
| `/stats/nfl/{season}/{week}` | `getPlayerStats(season, week)` | Player stats |
| `/players/nfl` | (not wrapped) | All players with metadata |

---

## Using sleeper.js

The `src/data/sleeper.js` file provides a thin wrapper around the Sleeper API:

```javascript
import { getLeague, getRosters, getMatchups } from '../data/sleeper';

// Fetch league info
const league = await getLeague("1050144625547218944");

// Fetch rosters (standings)
const rosters = await getRosters("1050144625547218944");

// Fetch week 5 matchups
const matchups = await getMatchups("1050144625547218944", 5);
```

### Error Handling

All functions throw on non-OK responses:

```javascript
try {
  const data = await getLeague(leagueId);
} catch (err) {
  console.error(`Failed: ${err.message}`);
}
```

---

## Using historyStore.js

The data fusion layer provides a unified API over both manual and Sleeper data:

```javascript
import {
  getAllSeasons,
  getSeason,
  getSeasonResults,
  getAvailableYears
} from '../data/historyStore';

// Get all seasons from both sources, newest first
const seasons = getAllSeasons();
// Returns: [{ year, leagueType, results, _source, ... }, ...]

// Get a specific season
const { source, season } = getSeason("dynasty", 2024);
// source: "leagueHistory" | "sleeperGenerated" | "none"

// Get just the results array
const results = getSeasonResults("redraft", 2023);
// Returns: [{ teamId, teamName, place, wins, ... }, ...]

// Get available years for a league type
const years = getAvailableYears("dynasty");
// Returns: [2024, 2023, 2022, 2021] (newest first)
```

### Data Priority

When both `leagueHistory.json` and `sleeperStandings.generated.json` have data for the same (leagueType, year):
- **Manual history wins** - it contains curated data like `finalsMVP`
- Sleeper data is only used for years not in manual history

---

## Mapping Sleeper Users to Team IDs

Sleeper uses numeric `user_id` strings. Map them to your `teams.json` IDs using `sleeperUserMap.js`:

```javascript
import { sleeperUserMap } from '../data/sleeperUserMap';

const sleeperUserId = "641816606695170048";
const teamId = sleeperUserMap.dynasty[sleeperUserId]; // "jeremy"
```

### Adding New Mappings

1. Run the app and go to `/debug`
2. Find the unmapped `user_id` in the roster data
3. Add to `sleeperUserMap.js`:
   ```javascript
   dynasty: {
     "NEW_USER_ID": "teamId",
   }
   ```

---

## Generation Scripts Pattern

All scripts follow the same pattern:

```javascript
// scripts/generateSomething.js

import fs from "node:fs";
import path from "node:path";

const BASE = "https://api.sleeper.app/v1";

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

async function main() {
  // 1. Load local config files
  const { sleeperLeagueIds } = await import(pathToFileUrl("src/data/sleeperLeagueIds.js"));
  const { sleeperUserMap } = await import(pathToFileUrl("src/data/sleeperUserMap.js"));

  // 2. Loop through leagues and years
  for (const [leagueType, years] of Object.entries(sleeperLeagueIds)) {
    for (const [year, leagueId] of Object.entries(years)) {
      // 3. Fetch from Sleeper API
      const data = await getJson(`${BASE}/league/${leagueId}/...`);

      // 4. Transform and collect
      // ...
    }
  }

  // 5. Write output
  const outPath = path.join(process.cwd(), "src/data/something.generated.json");
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2));
}

main().catch(console.error);
```

### Running Scripts

```bash
node scripts/generateSleeperStandings.js
node scripts/generateMatchupData.js
node scripts/generateAllData.js  # Runs all generators
```

---

## Fetching Weekly Data

Many endpoints require a week parameter (1-17 or 1-18):

```javascript
// Fetch all weeks for a season
const allMatchups = [];
for (let week = 1; week <= 17; week++) {
  const weekData = await getMatchups(leagueId, week);
  allMatchups.push({ week, matchups: weekData });
}
```

**Tip**: Add a small delay between requests to avoid rate limiting:
```javascript
await new Promise(r => setTimeout(r, 100)); // 100ms delay
```

---

## Points Calculation

Sleeper stores points as two fields:
- `fpts`: Integer part
- `fpts_decimal`: Decimal part (0-99)

```javascript
function calcPoints(settings) {
  const fpts = settings?.fpts ?? 0;
  const decimal = settings?.fpts_decimal ?? 0;
  return Math.round((fpts + decimal / 100) * 100) / 100;
}

// Example: fpts=1234, fpts_decimal=56 → 1234.56
```

---

## Common Patterns

### Get Current Season Standings
```javascript
import { getSeasonResults } from '../data/historyStore';

const standings = getSeasonResults("dynasty", 2024);
const champion = standings.find(r => r.place === 1);
```

### Build Head-to-Head Record
```javascript
// Will be in statsEngine.js
function buildH2H(matchups) {
  const h2h = {};

  for (const week of matchups) {
    // Group by matchup_id
    const pairs = groupBy(week.matchups, m => m.matchup_id);

    for (const [, teams] of Object.entries(pairs)) {
      if (teams.length !== 2) continue;

      const [a, b] = teams;
      // Record winner/loser
      // ...
    }
  }

  return h2h;
}
```

### Aggregate Owner Stats Across Seasons
```javascript
import { getAllSeasons } from '../data/historyStore';
import teams from '../data/teams.json';

function getOwnerCareerStats(teamId) {
  const seasons = getAllSeasons();
  const results = seasons
    .flatMap(s => s.results)
    .filter(r => r.teamId === teamId);

  return {
    seasonsPlayed: results.length,
    totalWins: results.reduce((sum, r) => sum + (r.wins || 0), 0),
    championships: results.filter(r => r.place === 1).length,
    avgFinish: results.reduce((sum, r) => sum + r.place, 0) / results.length,
  };
}
```

---

## Caching Strategy

| Data Type | Cache Location | Refresh Frequency |
|-----------|---------------|-------------------|
| Historical standings | `sleeperStandings.generated.json` | Weekly during season |
| Matchup data | `matchups.generated.json` | Weekly during season |
| Transactions | `transactions.generated.json` | Daily during season |
| Player metadata | `players.generated.json` | Annually |

All generated files are committed to git so the app works without API calls.
