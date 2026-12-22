import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,readdirSync} from 'node:fs';

const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(readdirSync('data').filter(k=>k.endsWith('.json')).map(k=>[k.slice(0,-5),JSON.parse(read('data/'+k))]));
const ctx=vm.createContext({});
vm.runInContext(read('src/analytics.js'),ctx);
vm.runInContext(read('src/app.js').split('\nboot().catch')[0],ctx);
ctx.initialize(data);

test('all owners can simulate every schedule without ever playing themselves',()=>{
  for(const s of [...data.current.seasons,...data.archive]){
    const m=ctx.analyticsModel(s);
    for(const a of m.rows){
      assert.equal(a.all.w+a.all.l+a.all.t,(m.rows.length-1)*s.through);
      assert.ok(Math.abs((a.all.w+.5*a.all.t)/(m.rows.length-1)-a.expected)<1e-9);
      for(const b of m.rows){
        const replay=ctx.analyticsReplay(m,a.id,b.id);
        assert.equal(replay.w+replay.l+replay.t,s.through);
        if(a===b){
          assert.equal(replay.delta,0);
          assert.equal(replay.w,a.w);
          assert.equal(replay.t,a.t);
        }
        for(const g of replay.weeks){
          const week=m.weeks[g.week-1];
          assert.notEqual(g.opp,a.id);
          const expected=week.get(a.id).opp===b.id?b.id:week.get(b.id).opp;
          assert.equal(g.opp,expected);
          assert.equal(g.against,week.get(expected).score);
          assert.equal(g.score,week.get(a.id).score);
        }
      }
    }
  }
});

test('weekly median, standard deviation, ties, direct matchups and recent form',()=>{
  const s={through:2,games:[[1,'a','b',5,5],[1,'c','d',8,0],[2,'a','d',9,4],[2,'b','c',10,4]]};
  const m=ctx.analyticsModel(s);
  const a=m.rows.find(t=>t.id==='a');
  assert.equal(m.field[0].median,5);
  assert.equal(m.field[1].median,6.5);
  assert.equal(a.deviation,2);
  assert.equal(a.recent,a.rate);
  assert.equal(a.all.t,1);
  const replay=ctx.analyticsReplay(m,'a','b');
  assert.equal(replay.weeks[0].opp,'b');
  assert.equal(replay.weeks[1].opp,'c');
  assert.equal(replay.t,1);
  assert.equal(replay.w,1);
  const tied=ctx.analyticsModel({through:1,games:[[1,'a','b',0,0],[1,'c','d',0,0]]});
  for(const t of tied.rows)assert.equal(t.power,50);
});

test('power rankings use season-relative scores and only cross eligible owners',()=>{
  const models=data.current.seasons.map(ctx.analyticsModel);
  const both=ctx.analyticsCross(models);
  const ids=models[0].rows.filter(r=>models[1].rows.some(t=>r.id===t.id));
  assert.equal(both.length,ids.length);
  for(const m of models){
    const half=m.rows.length*50;
    assert.ok(Math.abs(m.rows.reduce((total,t)=>total+t.power,0)-half)<1e-8);
    for(const t of m.rows){
      assert.ok(t.power>=0&&t.power<=100);
      assert.equal(t.recent,t.scores.slice(-4).reduce((v,g)=>v+g.rate,0)/Math.min(4,m.s.through));
    }
  }
  for(const t of both)assert.equal(t.power,(t.d+t.r)/2);
  assert.equal(ctx.analyticsCross(models.slice(0,1)).length,0);
});

test('all analytics deep links render safely with archived seasons and partial coverage',()=>{
  for(const f of ['both','dynasty','redraft']){
    for(const mode of ['power','luck','swap','scoring']){
      for(const year of new Set([...data.archive,...data.current.seasons].filter(s=>f==='both'||s.league===f).map(s=>s.year))){
        const html=ctx.analyticsView(f,mode,year,'bennyg~noah');
        assert.doesNotMatch(html,/undefined|NaN|Infinity/);
        assert.ok(html.includes(`#analytics/${f}/${mode}/${year}/bennyg~noah`));
        if(mode==='swap')assert.ok(html.includes('Simulated'));
        if(mode==='luck')assert.ok(html.includes('Expected standings'));
        if(mode==='scoring')assert.ok(html.includes('Weekly scoring ranks'));
      }
    }
  }
  assert.match(ctx.analyticsView('both','swap','2026','tom~bennyg'),/Tom has no games in 2026 Dynasty/);
  assert.match(ctx.analyticsView('dynasty','2022'),/Expected standings/);
  assert.doesNotMatch(ctx.analyticsView('both','scoring','<img>','<img>~<img>'),/<img>/);
});
