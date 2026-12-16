import assert from 'node:assert/strict';
import {readFile, writeFile, rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {ids} from './refresh.mjs';

const read=async key=>JSON.parse(await readFile('data/'+key+'.json','utf8'));
const archiveIds={
  dynasty:{2022:'792874648193855488',2023:'916793614913687552',2024:'1050144625547218944',2025:'1181664632808194048'},
  redraft:{2023:'1004964373909123072',2024:'1111432730882961408',2025:'1185776106366210048'}
};
const cents=points=>Math.round(100*points);
const slotsOf={
  QB:['QB'], RB:['RB'], WR:['WR'], TE:['TE'], K:['K'], DEF:['DEF'],
  FLEX:['RB','WR','TE'], SUPER_FLEX:['QB','RB','WR','TE']
};
async function request(path){
  const r=await fetch('https://api.sleeper.app/v1/'+path,{signal:AbortSignal.timeout(60000)});
  if(!r.ok)throw Error('Sleeper lineup data unavailable, HTTP '+r.status);
  return r.json();
}

// The sets of players assignable to distinct slots form a transversal matroid.
// In descending score order, accept a player only if an augmenting path can
// reassign the previous starters and seat everyone. This also handles multi-
// position players and overlapping flex slots without double-counting.
export function optimize(slots,candidates){
  assert.ok(slots.length&&slots.every(slot=>Object.hasOwn(slotsOf,slot)),'Unknown lineup rules');
  assert.equal(new Set(candidates.map(p=>p.id)).size,candidates.length,'Duplicate player');
  const picks=Array(slots.length).fill(null);
  function seat(p,visited){
    for(const [i,slot] of slots.entries()){
      if(visited.has(i))continue;
      if(p.original!==i&&!p.positions.some(pos=>slotsOf[slot].includes(pos)))continue;
      visited.add(i);
      if(!picks[i]||seat(picks[i],visited)){picks[i]=p;return true;}
    }
    return false;
  }
  for(const p of [...candidates].sort((a,b)=>b.points-a.points)){
    assert.ok(Number.isFinite(p.points),'Missing weekly points');
    seat(p,new Set());
  }
  assert.ok(picks.every(Boolean),'No valid lineup');
  return picks.reduce((n,p)=>n+cents(p.points),0)/100;
}
export function scoreRoster(m,slots,directory){
  assert.equal(m.starters.length,slots.length);
  const roster=m.players.map(id=>{
    const p=directory[id];
    assert.ok(p,'Missing player position');
    return {id,points:m.players_points[id],positions:p.fantasy_positions?.length?p.fantasy_positions:[p.position],
      // Actual start is evidence of eligibility in that slot even if the player
      // changed positions later (for example, Taysom Hill at QB in 2023).
      original:m.starters.indexOf(id)};
  });
  const started=m.starters.filter(id=>id!=='0');
  assert.equal(new Set(started).size,started.length);
  assert.ok(started.every(id=>m.players.includes(id)));
  const actual=started.reduce((sum,id)=>sum+cents(m.players_points[id]),0)/100;
  assert.equal(cents(actual),cents(m.points),'Starting scores disagree with Sleeper');
  // Only permit empty positions where the original manager actually left one.
  m.starters.forEach((id,i)=>{if(id==='0')roster.push({id:'vacancy'+i,original:i,points:0,positions:[]});});
  const best=optimize(slots,roster);
  assert.ok(best>=actual);
  return [actual,best];
}

// Join by draft pick and immutable player ID. Retain the archive's spelling
// of the name for display even if Sleeper renamed the player after the draft.
export async function collectLineups(s,history,teams,directory,get=request){
  const {year,through,league}=s;
  assert.ok(Object.hasOwn(ids,league),'Unexpected league');
  const ref=history.find(h=>h.year===year&&h.league===league);
  assert.ok(ref&&/^\d+$/.test(ref.sleeperLeagueId));
  assert.equal(ref.sleeperLeagueId,year===2026?ids[league]:archiveIds[league][year],'Unexpected season ID');
  const path='league/'+ref.sleeperLeagueId;
  const info=await get(path);
  assert.equal(info.league_id,ref.sleeperLeagueId);
  assert.equal(Number(info.season),year);
  assert.ok(through>=1&&through<info.settings.playoff_week_start);
  const slots=info.roster_positions.filter(v=>!['BN','IR','TAXI'].includes(v));
  const rosters=await get(path+'/rosters');
  const byRoster=new Map(rosters.map(r=>{
    const team=teams.find(t=>t.sleeperUserId===r.owner_id&&r.owner_id);
    assert.ok(team,'Missing roster owner');
    return [r.roster_id,team.id];
  }));
  const owners=Object.fromEntries([...byRoster.values()].map(id=>[id,[]]));
  assert.equal(Object.keys(owners).length,12);
  assert.ok(/^\d+$/.test(info.draft_id));
  const picks=await get('draft/'+info.draft_id+'/picks');
  assert.equal(picks.length,s.draft.length);
  const byId=new Map(),players=Object.create(null);
  for(const [n,,,name] of s.draft){
    const pick=picks.find(v=>v.pick_no===n);
    assert.equal(pick?.draft_id,info.draft_id,'Unrecognized pick');
    const id=pick.player_id;
    assert.ok(id&&!byId.has(id));
    assert.ok(name===pick.metadata.first_name+' '+pick.metadata.last_name||name===directory[id]?.full_name,
      'Player identity changed at '+year+' '+league+' #'+n);
    assert.ok(!Object.hasOwn(players,name),'Ambiguous player name');
    players[name]=Array(through).fill(null);
    byId.set(id,name);
  }
  const adjusted={};
  for(let w=1;w<=through;w++){
    const rows=await get(path+'/matchups/'+w);
    assert.equal(rows.length,12);
    assert.deepEqual(new Set(rows.map(m=>m.roster_id)),new Set(byRoster.keys()));
    const seen=new Set();
    for(const m of rows){
      const id=byRoster.get(m.roster_id);
      const game=s.games.find(([week,a,b])=>week===w&&(id===a||id===b));
      assert.ok(game,'Missing archived game');
      const total=id===game[1]?game[3]:game[4];
      // Efficiency always measures raw starters, even for commissioner overrides.
      assert.ok([m.points,m.custom_points].some(p=>Number.isFinite(p)&&cents(p)===cents(total)),
        'Unexpected score in '+league+' '+year+' week '+w);
      if(Number.isFinite(m.custom_points))(adjusted[id]??=[]).push(w);
      owners[id].push(scoreRoster(m,slots,directory));
      for(const key of m.players){
        assert.ok(!seen.has(key),'Player on two rosters');
        seen.add(key);
        if(byId.has(key))players[byId.get(key)][w-1]=m.players_points[key];
      }
    }
  }
  // Keep both measures whenever our model and Sleeper disagree.
  const reported={};
  for(const r of rosters){
    const id=byRoster.get(r.roster_id);
    if(!Number.isFinite(r.settings?.ppts))continue;
    const official=r.settings.ppts*100+(r.settings.ppts_decimal||0);
    const total=owners[id].reduce((sum,row)=>sum+cents(row[1]),0);
    if(official!==total)reported[id]=official/100;
  }
  return {league,year,through,owners,players,reported,adjusted};
}

// Weekly runs only revisit active seasons. Use --history for an explicit
// historical rebuild. Passing the already-loaded directory avoids a second
// large /players/nfl request in the same refresh.
export async function refreshLineups(directory,{history=false,get=request}={}){
  const [current,teams,refs,archive,old]=await Promise.all(
    ['current','teams','leagueHistory','archive','lineups'].map(read));
  const players=directory??await get('players/nfl');
  const seasons=[];
  for(const s of [...current.seasons,...archive]){
    const prior=old.seasons.find(p=>p.year===s.year&&p.league===s.league);
    const saved=!history&&archive.includes(s)&&prior&&prior.through===s.through;
    const row=saved?prior:await collectLineups(s,refs,teams,players,get);
    assert.ok(!prior||row.through>=prior.through,'Lineup data regression');
    seasons.push(row);
  }
  await writeFile('data/lineups.json.tmp',JSON.stringify({seasons})+'\n');
  await rename('data/lineups.json.tmp','data/lineups.json');
  console.log('Verified lineup scores for '+seasons.length+' league seasons.');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  await refreshLineups(undefined,{history:process.argv.includes('--history')});
