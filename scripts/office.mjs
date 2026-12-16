import assert from 'node:assert/strict';
import {readFile,writeFile,rename} from 'node:fs/promises';
import {ids,get as request} from './refresh.mjs';

const read=async key=>JSON.parse(await readFile('data/'+key+'.json','utf8'));
const denver=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Denver'});
// Sleeper assigns the leg when a claim is submitted. Count it from the
// Wednesday it clears. Week 1 also contains all preseason activity.
export function moveWeek(year,date){
  const sept=Date.UTC(year,8,1);
  const laborDay=sept+((8-new Date(sept).getUTCDay())%7)*86400000;
  return Math.max(1,1+Math.floor((Date.parse(date)-laborDay-2*86400000)/604800000));
}
async function collectOffice(s,id,teams,directory,get,live){
  const {league,year,through}=s;
  assert.ok(Object.hasOwn(ids,league)&&/^\d+$/.test(id));
  if(live)assert.equal(ids[league],id);
  const path='league/'+id;
  const info=await get(path);
  assert.equal(info.league_id,id);
  assert.equal(+info.season,year);
  const roster=await get(path+'/rosters');
  const key=new Map(roster.map(r=>[r.roster_id,teams.find(t=>r.owner_id&&t.sleeperUserId===r.owner_id)?.id]));
  assert.equal(key.size,12);
  assert.deepEqual(new Set(key.values()),new Set(s.games.flatMap(([,a,b])=>[a,b])));
  const owner=r=>{assert.ok(key.get(r),'Missing roster');return key.get(r);};
  const player=p=>{assert.ok(directory[p]&&/^[A-Za-z0-9]+$/.test(p),'Missing player '+p);return p;};
  const rosters={},spent={};
  for(const r of roster){
    rosters[owner(r.roster_id)]=r.players.map(player);
    spent[owner(r.roster_id)]=r.settings.waiver_budget_used??null;
  }
  assert.match(info.draft_id,/^\d+$/);
  const draft={},rookies=[];
  for(const p of await get('draft/'+info.draft_id+'/picks')){
    const row=s.draft.find(v=>v[0]===p.pick_no);
    assert.equal(row?.[2],owner(p.roster_id));
    assert.equal(p.draft_id,info.draft_id);
    draft[player(p.player_id)]=p.pick_no;
    if(String(p.metadata.years_exp)==='0')rookies.push(p.player_id);
  }
  assert.equal(Object.keys(draft).length,s.draft.length);
  const picks=[];
  if(live)for(const p of await get(path+'/traded_picks')){
    if(+p.season<=year)continue;
    assert.ok(Number.isInteger(+p.season)&&Number.isInteger(p.round)&&p.round>0);
    picks.push([+p.season,p.round,owner(p.roster_id),owner(p.owner_id)]);
  }
  assert.equal(new Set(picks.map(p=>p.slice(0,3).join('/'))).size,picks.length);
  const tx=[];
  for(let w=1;w<=18;w++){
    for(const t of await get(path+'/transactions/'+w)){
      if(t.status==='complete'&&['free_agent','waiver','trade','commissioner'].includes(t.type))tx.push(t);
    }
  }
  assert.equal(new Set(tx.map(t=>t.transaction_id)).size,tx.length);
  assert.deepEqual(new Set(tx.filter(t=>t.type==='trade').map(t=>t.transaction_id)),new Set(s.trades.map(t=>t.id)));
  const moves=[];
  for(const t of tx.sort((a,b)=>a.status_updated-b.status_updated||a.transaction_id.localeCompare(b.transaction_id))){
    assert.ok(Number.isFinite(t.status_updated));
    const date=denver.format(t.status_updated),week=moveWeek(year,date);
    const bid=t.type==='free_agent'?0:t.settings?.waiver_bid??null;
    assert.ok(bid===null||Number.isFinite(bid));
    for(const r of t.roster_ids){
      const mine=d=>Object.keys(d||{}).filter(p=>d[p]===r).map(player);
      moves.push({week,...(week!==t.leg?{leg:t.leg}:{}),date,id:t.transaction_id,type:t.type,owner:owner(r),adds:mine(t.adds),drops:mine(t.drops),bid});
    }
  }
  const budget=info.settings.waiver_type===2||moves.some(m=>m.bid>0)?info.settings.waiver_budget:null;
  return {league,year,through,budget,spent,rosters,picks,rounds:info.settings.draft_rounds,draft,rookies,moves};
}

export async function refreshOffice(directory,{get=request,history=false}={}){
  const [current,archive,refs,teams]=await Promise.all(['current','archive','leagueHistory','teams'].map(read));
  const old=await read('office').catch(e=>{if(e.code==='ENOENT')return {seasons:[]};throw e;});
  const seasons=[];
  for(const s of [...current.seasons,...archive]){
    const match=p=>p.year===s.year&&p.league===s.league;
    const saved=old.seasons.find(match), live=current.seasons.includes(s);
    if(!live&&saved&&!history){seasons.push(saved);continue;}
    const row=await collectOffice(s,refs.find(match).sleeperLeagueId,teams,directory,get,live);
    const seen=new Set(row.moves.map(m=>m.id));
    assert.ok(!saved||saved.moves.every(m=>seen.has(m.id)),'Completed moves disappeared');
    seasons.push(row);
  }
  await writeFile('data/office.json.tmp',JSON.stringify({seasons})+'\n');
  await rename('data/office.json.tmp','data/office.json');
  console.log('Verified transactions and rosters for '+seasons.length+' seasons.');
}
