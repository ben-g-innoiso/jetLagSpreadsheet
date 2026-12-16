// Compact weekly snapshots. Use only settled games, including in the playoffs
// where the API also supplies scores for teams on bye or already eliminated.
import assert from 'node:assert/strict';
import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {get as request,ids} from './refresh.mjs';
import {scoreRoster} from './lineups.mjs';

const read=async file=>JSON.parse(await readFile('data/'+file+'.json','utf8'));
const matches=s=>p=>s.league===p.league&&s.year===p.year;
const allowed={
  dynasty:{2022:'792874648193855488',2023:'916793614913687552',2024:'1050144625547218944',2025:'1181664632808194048',2026:ids.dynasty},
  redraft:{2023:'1004964373909123072',2024:'1111432730882961408',2025:'1185776106366210048',2026:ids.redraft}
};

export function compactBox(m,slots,directory,raw,official){
  const [actual]=scoreRoster(m,slots,directory);
  assert.equal(actual,raw,'Box and lineup totals disagree');
  assert.equal(m.custom_points??m.points,official,'Box and official scores disagree');
  const bench=m.players.filter(p=>!m.starters.includes(p));
  return [...m.starters,...bench].map(id=>{
    assert.match(id,/^(\d+|[A-Z]{2,3})$/);
    return [id,id==='0'?0:m.players_points[id]];
  });
}

async function collect(s,refs,teams,lineups,post,directory,get){
  const {year,league}=s;
  const id=refs.find(matches(s))?.sleeperLeagueId;
  assert.ok(Object.hasOwn(allowed,league)&&id&&id===allowed[league][year],'Unexpected box season');
  const path='league/'+id;
  const [info,rosters]=await Promise.all([get(path),get(path+'/rosters')]);
  assert.equal(info.league_id,id);
  assert.equal(Number(info.season),year);
  assert.equal(info.settings.playoff_week_start,15);
  const slots=info.roster_positions.filter(v=>!['BN','IR','TAXI'].includes(v));
  const owners=new Map(rosters.map(r=>{
    const team=teams.find(t=>t.sleeperUserId&&r.owner_id===t.sleeperUserId);
    assert.ok(team,'Unknown box owner');
    return [team.id,r.roster_id];
  }));
  assert.equal(owners.size,12);
  assert.equal(new Set(owners.values()).size,12);
  const weeks=[];
  const bracket=post.seasons.find(matches(s));
  const finals=bracket?[...bracket.winners,...bracket.losers].filter(g=>g.winner):[];
  const lu=lineups.seasons.find(matches(s));
  assert.equal(lu.through,s.through);
  for(let week=1;week<=Math.max(s.through,...finals.map(g=>g.week));week++){
    const regular=week<=s.through;
    const games=regular?s.games.filter(g=>g[0]===week).map(([,a,b,x,y])=>({a,b,x,y})):finals.filter(g=>g.week===week);
    assert.ok(regular?games.length===6:games.length>0,'Missing settled games');
    const rows=await get(path+'/matchups/'+week);
    const byRoster=new Map(rows.map(r=>[r.roster_id,r]));
    assert.equal(byRoster.size,rows.length,'Duplicate box');
    const result={},seen=new Set();
    for(const {a,b,x,y} of games){
      const left=byRoster.get(owners.get(a)),right=byRoster.get(owners.get(b));
      assert.ok(left?.matchup_id&&left.matchup_id===right?.matchup_id,'Opponents disagree');
      for(const [key,m,score] of [[a,left,x],[b,right,y]]){
        assert.ok(!Object.hasOwn(result,key),'Multiple games for one owner');
        const correction=s.adjustments?.find(([w,o])=>w===week&&o===key);
        if(correction)assert.equal(correction[2],score);
        const raw=regular?lu.owners[key][week-1][0]:m.points;
        result[key]=compactBox(m,slots,directory,raw,correction?.[3]??score);
        for(const p of m.players){
          assert.ok(!seen.has(p),'Duplicate rostered player');
          seen.add(p);
        }
      }
    }
    weeks.push(result);
  }
  return {league,year,slots,weeks};
}

export function preserveBoxes(old,seasons){
  for(const prior of old.seasons){
    const fresh=seasons.find(matches(prior));
    assert.ok(fresh&&fresh.weeks.length>=prior.weeks.length,'Missing box season or week');
    assert.deepEqual(fresh.slots,prior.slots,'Lineup rules changed');
    for(const [i,week] of prior.weeks.entries()){
      for(const [key,row] of Object.entries(week)){
        assert.deepEqual(fresh.weeks[i][key],row,'Review changed player scores for '+prior.league+' '+prior.year+' W'+(i+1)+' '+key);
      }
    }
  }
}

export async function refreshBoxes(directory,{get=request,history=false}={}){
  const [current,archive,teams,refs,lineups,post,office]=await Promise.all(
    ['current','archive','teams','leagueHistory','lineups','postseason','office'].map(read));
  const old=await read('boxes').catch(err=>{
    if(err.code!=='ENOENT')throw err;
    return {players:{},seasons:[]};
  });
  directory??=await get('players/nfl');
  const seasons=[];
  for(const s of [...current.seasons,...archive]){
    const stored=old.seasons.find(matches(s));
    const row=stored&&!history&&archive.includes(s)?stored:await collect(s,refs,teams,lineups,post,directory,get);
    seasons.push(row);
  }
  preserveBoxes(old,seasons);
  const players={},keys=new Set();
  for(const s of seasons){
    for(const week of s.weeks)for(const row of Object.values(week))for(const [key] of row)keys.add(key);
    // Include players who were selected or moved but never appeared in a
    // settled matchup. Draft and transaction joins use IDs, never spellings.
    const o=office.seasons.find(matches(s));
    if(!o)continue;
    for(const id of Object.keys(o.draft))keys.add(id);
    for(const id of Object.values(o.rosters).flat())keys.add(id);
    for(const m of o.moves)for(const id of [...m.adds,...m.drops])keys.add(id);
  }
  for(const key of keys){
    if(key==='0')continue;
    assert.match(key,/^(\d+|[A-Z]{2,3})$/);
    const p=directory[key];
    if(!p&&old.players[key]){players[key]=old.players[key];continue;}
    assert.ok(p&&p.player_id===key,'Unknown NFL player');
    const name=p.full_name||[p.first_name,p.last_name].filter(Boolean).join(' ');
    const eligible=(p.fantasy_positions?.length?p.fantasy_positions:[p.position])
      .filter(pos=>['QB','RB','WR','TE','K','DEF'].includes(pos));
    const position=eligible.includes(p.position)?p.position:eligible[0]||p.position;
    assert.ok(name&&position);
    const birth=Number(p.birth_date?.slice(0,4));
    players[key]=[name,position,birth>1900&&birth<2026?2026-birth:null];
  }
  await writeFile('data/boxes.json.tmp',JSON.stringify({players,seasons})+'\n');
  await rename('data/boxes.json.tmp','data/boxes.json');
  console.log('Verified '+seasons.length+' box score seasons and '+Object.keys(players).length+' player logs.');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  await refreshBoxes(undefined,{history:process.argv.includes('--history')});
