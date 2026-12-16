// Refresh all snapshots from the same player directory. The caller must run tests before publishing.
import {refresh,get} from './refresh.mjs';
import {refreshLineups} from './lineups.mjs';
import {refreshPostseason} from './postseason.mjs';

const players=await get('players/nfl');
await refresh(players);
await refreshLineups(players);
await refreshPostseason();
