# Data Schemas

Complete reference for all data structures in the codebase.

## Core Data Files

### teams.json

Owner metadata for all league members (active and inactive).

```typescript
interface Team {
  id: string;              // Unique identifier (e.g., "jeremy")
  owner: string;           // Display name (e.g., "Jeremy")
  redraftName: string;     // Current redraft team name
  dynastyName: string;     // Current dynasty team name
  logo: string;            // Path to logo image (e.g., "/logos/Jeremy.png")
  joinedYear: number | ""; // Year joined league (2015-2022)
  rivalOwner: string;      // Rival's owner name (optional)
  primaryColor: string;    // Reserved for future use
  secondaryColor: string;  // Reserved for future use
  slug: string;            // Reserved for future use
  notes: string;           // Reserved for future use
  redraftActive: boolean;  // Currently in redraft league
  dynastyActive: boolean;  // Currently in dynasty league
}
```

**Active Owners (2024)**: 13 owners with `redraftActive: true` or `dynastyActive: true`
**Inactive Owners**: 13 former members with both flags `false`

---

### leagueHistory.json

Manual historical data for all seasons. This is the source of truth for completed seasons.

```typescript
interface SeasonHistory {
  year: number;           // Season year (2015-2024)
  league: "redraft" | "dynasty";
  results: SeasonResult[];
}

interface SeasonResult {
  year: number;           // Same as parent year
  league: "redraft" | "dynasty";
  place: number;          // Final placement (1-12)
  teamId: string;         // Reference to teams.json id
  teamName: string;       // Team name that season
  finalsMVP?: string;     // MVP description (champions only)
  points: number;         // Total season points (e.g., 1659.16)
  regularSeasonRank: number;  // Pre-playoff seeding (1-12)
  wins: number;           // Regular season wins
  losses: number;         // Regular season losses
}
```

**Current Coverage**:
- Redraft: 2015-2024 (10 seasons)
- Dynasty: 2021-2024 (4 seasons)

---

### sleeperLeagueIds.js

Maps league types and years to Sleeper league IDs.

```typescript
const sleeperLeagueIds = {
  dynasty: {
    2022: "792874648193855488",
    2023: "916793614913687552",
    2024: "1050144625547218944",
    2025: "1181664632808194048",
  },
  redraft: {
    2023: "1004964373909123072",
    2024: "1111432730882961408",
    2025: "1185776106366210048",
  },
};
```

---

### sleeperUserMap.js

Maps Sleeper user_id strings to internal teamId.

```typescript
const sleeperUserMap = {
  dynasty: {
    "641816606695170048": "jeremy",
    "730614895829221376": "nihal",
    // ... 12 total mappings
  },
  redraft: {
    // Same mappings except:
    // - No fuzzy (dynasty only)
    // - Has tom: "862733014348742656": "tom"
  },
};
```

**Key Difference**: Dynasty has `fuzzy`, Redraft has `tom`.

---

### sleeperStandings.generated.json

Auto-generated from Sleeper API. Do not edit manually.

```typescript
interface GeneratedStandings {
  generatedAt: string;     // ISO timestamp of generation
  seasons: SleeperSeason[];
}

interface SleeperSeason {
  leagueType: "dynasty" | "redraft";
  year: number;
  leagueId: string;        // Sleeper league ID
  leagueName: string;      // League name on Sleeper
  season: string;          // Season string from Sleeper
  totalRosters: number;    // Usually 12
  results: SleeperResult[];
  unmappedCount: number;   // Number of unmapped owners
  unmapped: SleeperResult[]; // Unmapped owner details
}

interface SleeperResult {
  teamId: string;          // Mapped to teams.json or "UNMAPPED_xxx"
  teamName: string;        // Display name
  ownerId: string;         // Sleeper user_id
  ownerName: string | null;// Sleeper display_name
  wins: number;
  losses: number;
  ties: number;
  points: number;          // Total fantasy points
  place: number;           // Calculated rank (1-12)
}
```

---

## Future Generated Data Schemas

### matchups.generated.json (Planned)

Weekly head-to-head matchup data.

```typescript
interface GeneratedMatchups {
  generatedAt: string;
  seasons: MatchupSeason[];
}

interface MatchupSeason {
  leagueType: "dynasty" | "redraft";
  year: number;
  weeks: MatchupWeek[];
}

interface MatchupWeek {
  week: number;            // 1-17 (or 18)
  matchups: Matchup[];
}

interface Matchup {
  matchup_id: number;      // Sleeper's matchup grouping
  team1: MatchupTeam;
  team2: MatchupTeam;
}

interface MatchupTeam {
  teamId: string;          // Mapped owner ID
  points: number;          // Weekly points
  roster: string[];        // Player IDs (optional)
}
```

---

### transactions.generated.json (Planned)

All trades and waiver moves.

```typescript
interface GeneratedTransactions {
  generatedAt: string;
  trades: Trade[];
  waivers: WaiverMove[];
}

interface Trade {
  leagueType: "dynasty" | "redraft";
  year: number;
  week: number;
  timestamp: number;       // Unix timestamp
  parties: string[];       // teamIds involved (2+)
  adds: Record<string, string[]>;  // teamId -> player_ids added
  drops: Record<string, string[]>; // teamId -> player_ids dropped
  draftPicks: DraftPickTrade[];    // For dynasty
}

interface DraftPickTrade {
  season: string;          // Year of pick
  round: number;
  fromTeamId: string;
  toTeamId: string;
}

interface WaiverMove {
  leagueType: "dynasty" | "redraft";
  year: number;
  week: number;
  timestamp: number;
  teamId: string;
  added: string[];         // player_ids added
  dropped: string[];       // player_ids dropped
  type: "waiver" | "free_agent";
}
```

---

### drafts.generated.json (Planned)

Draft picks and results.

```typescript
interface GeneratedDrafts {
  generatedAt: string;
  drafts: Draft[];
}

interface Draft {
  leagueType: "dynasty" | "redraft";
  year: number;
  draftId: string;
  type: "snake" | "linear" | "auction";
  status: "complete" | "in_progress" | "scheduled";
  picks: DraftPick[];
}

interface DraftPick {
  round: number;
  pickNumber: number;      // Overall pick (1-144 for 12-team, 12-round)
  teamId: string;          // Who made the pick
  playerId: string;        // Sleeper player ID
  playerName?: string;     // Resolved player name (if available)
}
```

---

## Sleeper API Response Schemas

### League Response
```typescript
interface SleeperLeague {
  league_id: string;
  name: string;
  season: string;
  total_rosters: number;
  status: "pre_draft" | "drafting" | "in_season" | "complete";
  settings: LeagueSettings;
}
```

### Roster Response
```typescript
interface SleeperRoster {
  roster_id: number;
  owner_id: string;
  players: string[];       // Player IDs
  settings: {
    wins: number;
    losses: number;
    ties: number;
    fpts: number;          // Integer part of points
    fpts_decimal: number;  // Decimal part (divide by 100)
  };
}
```

### Matchup Response
```typescript
interface SleeperMatchup {
  roster_id: number;
  matchup_id: number;      // Teams with same ID play each other
  points: number;
  starters: string[];
  players: string[];
}
```

### Transaction Response
```typescript
interface SleeperTransaction {
  type: "trade" | "waiver" | "free_agent";
  status: "complete" | "failed";
  roster_ids: number[];
  adds: Record<string, number>;   // player_id -> roster_id
  drops: Record<string, number>;  // player_id -> roster_id
  draft_picks: SleeperDraftPick[];
  created: number;         // Unix timestamp (ms)
}
```

---

## Data Flow Diagram

```
┌─────────────────────┐     ┌─────────────────────┐
│  leagueHistory.json │     │    Sleeper API      │
│  (Manual, 2015+)    │     │  (Live, 2022+)      │
└──────────┬──────────┘     └──────────┬──────────┘
           │                           │
           │                    ┌──────▼──────┐
           │                    │  Generate   │
           │                    │  Scripts    │
           │                    └──────┬──────┘
           │                           │
           │               ┌───────────▼───────────┐
           │               │ *.generated.json      │
           │               │ (Cached Sleeper data) │
           │               └───────────┬───────────┘
           │                           │
           └──────────┬────────────────┘
                      │
              ┌───────▼───────┐
              │ historyStore  │
              │ (Data Fusion) │
              └───────┬───────┘
                      │
              ┌───────▼───────┐
              │   React App   │
              │  (Pages/UI)   │
              └───────────────┘
```

**Priority**: Manual history always takes precedence when both sources have data for the same (leagueType, year).
