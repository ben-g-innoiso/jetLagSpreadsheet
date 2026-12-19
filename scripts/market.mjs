// Data from Stats Guy Fantasy · https://statsguyfantasy.com/developers/docs
import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {tradeQuotes} from './trade-quotes.mjs';

// Day before each completed Sleeper draft began, using America/Denver start dates.
const cutoff={2022:'2022-09-04',2023:'2023-05-21',2024:'2024-05-04',2025:'2025-05-10',2026:'2026-05-02'};
const format={format:'sf_dynasty',tep:'std',passTd:'4pt'};

async function rankings(date){
  const query=new URLSearchParams({...format,limit:1000});
  if(date)query.set('date',date);
  const response=await fetch('https://api.statsguyfantasy.com/api/v1/rankings?'+query,{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Rankings unavailable, HTTP '+response.status);
  return response.json();
}

function snapshot(data,pool,date){
  if(Object.entries(format).some(([k,v])=>data[k]!==v)||data.offset!==0||
     !Array.isArray(data.rankings)||data.rankings.length!==data.total||data.total<100)
    throw Error('Incomplete or incorrect market board');
  const asOf=data.asOf?.slice(0,10);
  if(!/^\d{4}-\d\d-\d\d$/.test(asOf)||!Number.isFinite(Date.parse(asOf))||
    new Date(asOf).toISOString().slice(0,10)!==asOf||(date&&date!==asOf))
    throw Error('Unexpected market date');
  const players={},seen=new Set();
  for(const {id,position,positionRank,rank,value} of data.rankings){
    if(typeof id!=='string'||!/^\d+$/.test(id)||seen.has(id)||!['QB','RB','WR','TE'].includes(position)||
       ![positionRank,rank,value].every(v=>Number.isSafeInteger(v)&&v>0))
      throw Error('Invalid player or duplicate quote');
    seen.add(id);
    // Preserve source ranks across the full board, even when only a few players were drafted here.
    if(pool.has(id))players[id]=[position,positionRank,rank,value];
  }
  if(!Object.keys(players).length)throw Error('No drafted players matched');
  return {asOf,players};
}

export async function buildMarket(seasons,get=rankings,previous={}){
  const drafts=seasons.filter(s=>s.league==='dynasty'&&Object.keys(s.draft).length);
  const pool=new Set(drafts.flatMap(s=>Object.keys(s.draft)));
  for(const season of drafts)for(const move of season.moves||[]){
    if(move.type==='trade')for(const pid of move.adds)pool.add(pid);
  }
  const latest=snapshot(await get(),pool);
  if(latest.asOf<(previous.latest?.asOf||''))throw Error('Older than saved market board');
  const result={source:'Stats Guy Fantasy',...format,drafts:{},latest};
  for(const {year,draft} of drafts){
    const date=cutoff[year];
    if(!date||date>latest.asOf)continue;
    const saved=previous.drafts?.[year];
    result.drafts[year]=saved?.asOf===date?saved:snapshot(await get(date),new Set(Object.keys(draft)),date);
  }
  const preseason=latest.asOf.slice(0,4)+'-09-01';
  if(preseason<latest.asOf){
    result.preseason=previous.preseason?.asOf===preseason?previous.preseason:snapshot(await get(preseason),pool,preseason);
  }
  return result;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const file=new URL('../data/market.json',import.meta.url);
  const {seasons}=JSON.parse(await readFile(new URL('office.json',file),'utf8'));
  const previous=JSON.parse(await readFile(file,'utf8').catch(e=>{if(e.code==='ENOENT')return '{}';throw e;}));
  const market=await buildMarket(seasons,rankings,previous);
  const archive=JSON.parse(await readFile(new URL('archive.json',file),'utf8'));
  const current=JSON.parse(await readFile(new URL('current.json',file),'utf8'));
  market.trades=await tradeQuotes([...archive,...current.seasons],seasons,market.latest.asOf,cutoff,previous.trades);
  const temp=new URL('market.json.tmp',file);
  await writeFile(temp,JSON.stringify(market)+'\n');
  await rename(temp,file);
  console.log('Saved Superflex market for '+market.latest.asOf);
}
