// Reuse responses so each Sleeper resource is read once per refresh.
import {refresh,get} from './refresh.mjs';
import {refreshLineups} from './lineups.mjs';
import {refreshPostseason} from './postseason.mjs';
import {refreshOffice} from './office.mjs';
import {refreshBoxes} from './boxes.mjs';

const requests=new Map();
function cached(path){
  if(!requests.has(path))requests.set(path,get(path));
  return requests.get(path);
}
const directory=await cached('players/nfl');
await refresh(directory,cached);
await refreshLineups(directory,{get:cached});
await refreshPostseason({request:cached});
await refreshOffice(directory,{get:cached});
await refreshBoxes(directory,{get:cached});
await import('./publish-week.mjs');
