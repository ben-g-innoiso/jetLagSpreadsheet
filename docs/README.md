# JetLag Fantasy Football League Website

A React-based stats hub for a fantasy football league, integrating historical data with the Sleeper API.

## Quick Start

```bash
npm install
npm run dev          # Start development server
npm run build        # Build for production
```

## Tech Stack

- **Framework**: React 19.1 + Vite 6.3
- **Styling**: Tailwind CSS 4.1
- **Routing**: React Router 7.6 (HashRouter for GitHub Pages)
- **Charts**: Recharts (to be added)
- **Deployment**: GitHub Pages

## Project Structure

```
src/
├── components/           # Reusable UI components
│   └── ScrollToTop.jsx   # Scrolls to top on route change
├── data/                 # Data layer
│   ├── leagueHistory.json         # Manual historical data (2015-2024)
│   ├── teams.json                 # Owner metadata
│   ├── sleeper.js                 # Sleeper API wrapper
│   ├── historyStore.js            # Data fusion layer (merges sources)
│   ├── sleeperLeagueIds.js        # League ID mappings by year
│   ├── sleeperUserMap.js          # Sleeper user_id → teamId mapping
│   └── sleeperStandings.generated.json  # Auto-generated standings
├── pages/                # Route components
│   ├── Home.jsx          # Main leaderboard + history
│   ├── TeamPage.jsx      # Individual owner stats
│   ├── Standings.jsx     # Current season standings
│   └── SleeperDebug.jsx  # Dev tool for Sleeper API
├── App.jsx               # Root component with routes
└── main.jsx              # Entry point

scripts/
├── generateSleeperStandings.js  # Fetches standings from Sleeper API

docs/
├── README.md             # This file
├── DATA_SCHEMAS.md       # All data structures documented
├── API_PATTERNS.md       # How to use the data layer
└── COMPONENT_GUIDE.md    # Component patterns and styling
```

## Data Sources

### 1. Manual History (`leagueHistory.json`)
- **Coverage**: Redraft 2015-2024, Dynasty 2021-2024
- **Content**: Final standings, wins/losses, points, finalsMVP
- **Priority**: Always used over Sleeper when available

### 2. Sleeper API (via generated files)
- **Coverage**: Dynasty 2022-2025, Redraft 2023-2025
- **Content**: Live standings, matchups, transactions, drafts
- **Scripts**: Run `node scripts/generateSleeperStandings.js` to update

### 3. Data Fusion (`historyStore.js`)
Merges both sources with these rules:
- Manual history takes precedence for overlapping seasons
- Provides unified API: `getAllSeasons()`, `getSeason()`, `getSeasonResults()`

## Key Files for AI Context

| File | Purpose |
|------|---------|
| `src/data/historyStore.js` | Core data fusion logic |
| `src/data/sleeper.js` | Sleeper API wrapper |
| `src/data/teams.json` | All 26 owners with metadata |
| `src/data/leagueHistory.json` | 10 years of manual history |
| `src/pages/Home.jsx` | Main leaderboard calculations |
| `src/pages/TeamPage.jsx` | Individual owner stat aggregation |

## Leagues

| League | Type | Active Owners | Sleeper Data |
|--------|------|---------------|--------------|
| Redraft | Annual redraft | 12 | 2023-2025 |
| Dynasty | Keeper league | 12 | 2022-2025 |

## Active Owners (2024)

jeremy, noah, connor, gil, david, chris, nihal, joemass, jaylos, doorhy, bennyg, tom (redraft), fuzzy (dynasty)

## Common Tasks

### Add a new season manually
1. Edit `src/data/leagueHistory.json`
2. Add new season object with `year`, `league`, and `results` array

### Map a new Sleeper user
1. Run the debug page (`/debug`) to find unmapped user_ids
2. Add mapping to `src/data/sleeperUserMap.js`

### Update Sleeper standings
```bash
node scripts/generateSleeperStandings.js
```

### Add a new owner
1. Add entry to `src/data/teams.json`
2. Add logo to `public/logos/`
3. Map Sleeper user_id in `sleeperUserMap.js`
