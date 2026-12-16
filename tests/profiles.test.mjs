import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=path=>readFileSync(path,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','archive','current','postseason','lineups'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const ctx=vm.createContext({console});
for(const file of ['profiles','playoffs','assets','app']){
  vm.runInContext(read('src/'+file+'.js').split('async function boot(')[0],ctx);
}
ctx.initialize(data);
const formats=['both','dynasty','redraft'];

test('profiles expose historical records, current standings and valid game links for each owner',()=>{
  for(const team of data.teams)for(const f of formats){
    const html=ctx.profileView(team.id,f);
    assert.doesNotMatch(html,/undefined|NaN|Infinity|#compare\/undefined/);
    assert.ok(html.includes('#hall/'+f));
    const rows=data.leagueHistory.filter(s=>f==='both'||f===s.league).flatMap(s=>s.results.filter(r=>r.teamId===team.id));
    if(!rows.length)assert.match(html,/No completed/);
    else {
      const wins=rows.reduce((sum,r)=>sum+r.wins,0), losses=rows.reduce((sum,r)=>sum+r.losses,0);
      assert.ok(html.includes('>'+wins+'–'+losses+'<'));
      assert.equal((html.match(/class="pf-cup"/g)||[]).length,rows.filter(r=>r.place===1).length);
    }
    const log=ctx.profileLog(team.id,f);
    const pairs=ctx.profileRivals(log);
    assert.equal(pairs.reduce((n,p)=>n+p.n,0),log.length);
    for(const p of pairs){
      const meetings=log.filter(g=>g.b===p.id);
      assert.equal(p.w,meetings.filter(g=>g.x>g.y).length);
      assert.equal(p.l,meetings.filter(g=>g.x<g.y).length);
      assert.ok(html.includes('#compare/'+team.id+'/'+p.id+'/'+f));
    }
  }
});
test('streaks never cross gaps, ties, seasons or formats',()=>{
  const game=(week,x=2,year=2026,league='dynasty')=>({week,x,y:1,year,league});
  const runs=ctx.profileRuns([game(14,2,2025),game(1),game(2),game(3,1),game(4),game(5),game(7),game(8,0),game(9,0),game(10,0,2026,'redraft')]);
  assert.equal(runs.W.n,2);
  assert.equal(runs.L.n,2);
  assert.equal(runs.W.first.week,1);
  assert.equal(runs.L.last.week,9);
  assert.equal(ctx.profileRuns([game(1),game(2,2,2026,'redraft')]).W.n,1);
});
test('the all-time ranking counts completed seasons, labels ties and matches the published formula',()=>{
  for(const f of formats){
    const {pool,min}=ctx.profileRanks(f);
    const seasons=data.leagueHistory.filter(s=>s.results.length&&(f==='both'||s.league===f));
    assert.equal(min,Math.ceil(seasons.length/2));
    for(const t of pool){
      assert.ok(t.n>=min);
      const score=t.w/(t.w+t.l)*50+(t.playoffs*20+t.podium*15+t.rings*15)/t.n;
      assert.ok(Math.abs(score-t.score)<0.005001);
      assert.equal(t.rank,1+pool.filter(o=>o.score>t.score).length);
    }
    const html=ctx.hallView(f);
    assert.doesNotMatch(html,/undefined|NaN|Infinity/);
    assert.ok(html.includes('Hall of Shame'));
    assert.ok(html.includes('Hall of Fame'));
    const {fame,shame}=ctx.hallRecords(f);
    const logs=[...data.archive,...data.current.seasons].filter(s=>f==='both'||s.league===f);
    const scores=logs.flatMap(s=>s.games.flatMap(([w,a,b,x,y])=>
      [[a,x],[b,y]].map(([id,p])=>s.adjustments?.find(([week,team])=>week===w&&team===id)?.[3]??p)));
    assert.equal(fame.find(([k])=>k==='Highest weekly score')[1][0][1],Math.max(...scores).toFixed(2));
    assert.equal(shame.find(([k])=>k==='Lowest weekly score')[1][0][1],Math.min(...scores).toFixed(2));
    const last=shame.find(([k])=>k==='Most last-place finishes')[1];
    const counts=data.teams.map(t=>seasons.filter(s=>s.results.find(r=>r.teamId===t.id&&r.place===s.results.length)).length);
    assert.equal(last.length,counts.filter(c=>c===Math.max(...counts)).length);
  }
});

test('hall links connect scored draft picks, trade packages, playoff records and adjusted games',()=>{
  const html=ctx.hallView('both');
  const game=ctx.profileLog('doorhy','redraft').find(g=>g.year===2024&&g.week===12);
  assert.equal(game.x,320);
  assert.match(ctx.profileScoreNote(game),/Adjusted from 99.80/);
  assert.match(html,/#assets\/(redraft|dynasty)\/tree\/\d+/);
  assert.match(html,/#assets\/(redraft|dynasty)\/grades\/\d{4}\/\w+/);
  assert.match(html,/#playoffs\/(redraft|dynasty)\/\d{4}\/championship/);
  assert.doesNotMatch(ctx.hallView('dynasty'),/Adjusted from 99.80/);
});
