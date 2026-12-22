import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validate,collect,ids,sleeperMaxPF} from '../scripts/refresh.mjs';
const load=name=>JSON.parse(readFileSync(`data/${name}.json`,'utf8'));
const teams=load('teams'),current=load('current');
test('Sleeper potential points retain hundredths and missing totals stay unknown',()=>{
  assert.equal(sleeperMaxPF({ppts:1943,ppts_decimal:2}),1943.02);
  assert.equal(sleeperMaxPF({ppts:0}),0);
  assert.equal(sleeperMaxPF({fpts:1100}),null);
  assert.throws(()=>sleeperMaxPF({ppts:1370,ppts_decimal:101}),/Invalid Max PF/);
});
test('reject missing games, mismatched scores, missing trades and unknown leagues',async()=>{
  for(const s of current.seasons){
    validate(s,s);
    assert.throws(()=>validate({...s,games:s.games.slice(1)},s));
    const changed=structuredClone(s);
    changed.games[0][3]+=1;
    assert.throws(()=>validate(changed,s));
    if(s.trades.length)assert.throws(()=>validate({...s,trades:[]},s));
  }
  let called=false;
  await assert.rejects(collect('other',teams,null,()=>{called=true;},{}));
  assert.equal(called,false);
});
test('read only the two allowed IDs, respect overrides and attribute a re-traded pick',async()=>{
  for(const s of current.seasons){
    const map=new Map(s.standings.map((r,i)=>[r.id,i+1]));
    const old={...s,trades:[]};
    const prefix='league/'+ids[s.league];
    const request=async path=>{
      assert.ok(path===prefix||path.startsWith(prefix+'/'));
      if(path===prefix)return {league_id:ids[s.league],season:'2026',settings:{playoff_week_start:15}};
      if(path.endsWith('/rosters'))return s.standings.map(r=>({
        owner_id:teams.find(t=>t.id===r.id).sleeperUserId,roster_id:map.get(r.id),
        settings:{wins:r.w,losses:r.l,ties:r.t,fpts:r.pf,fpts_against:r.pa,ppts:1943,ppts_decimal:2}
      }));
      const week=Number(path.split('/').pop());
      if(path.includes('/matchups/'))return s.games.filter(g=>g[0]===week).flatMap(([,a,b,x,y],i)=>[
        {matchup_id:i+1,roster_id:map.get(a),points:0,custom_points:x},
        {matchup_id:i+1,roster_id:map.get(b),points:y}
      ]);
      return week===1?[{type:'trade',status:'complete',roster_ids:[1,2],transaction_id:'1',created:1778000000000,
        adds:{123:1},draft_picks:[{season:'2027',round:1,roster_id:3,owner_id:2,previous_owner_id:1}]}]:[];
    };
    const out=await collect(s.league,teams,old,request,{123:{full_name:'Example'}});
    assert.deepEqual(out.games,s.games);
    assert.equal(out.standings[0].maxPF,s.league==='dynasty'?1943.02:undefined);
    assert.deepEqual(out.trades[0].got[s.standings[1].id],[[2027,1,s.standings[2].id]]);
  }
});
