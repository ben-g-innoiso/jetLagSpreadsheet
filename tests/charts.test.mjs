import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','current','archive','postseason','boxes','office'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const nodes={};
const ctx=vm.createContext({console,location:{},document:{getElementById:id=>nodes[id]}});
for(const k of ['analytics','office','museum','charts','app'])vm.runInContext(read('src/'+k+'.js').split('async function boot(')[0],ctx);
ctx.initialize(data);
const logs=vm.runInContext('snapshots',ctx);
const modes=['matrix','schedule','career','activity'];

test('charts reject hostile route segments and retain working empty states',()=>{
  const bad='"><img src=x>';
  for(const f of ['both','dynasty','redraft',bad])for(const mode of [...modes,bad,'__proto__']){
    const html=ctx.chartsView(f,mode,bad,bad);
    assert.doesNotMatch(html,/undefined|NaN|Infinity|<img|<script|__proto__/);
    assert.equal(html.match(/<h1>/g).length,1);
    ctx.bindCharts(f,mode,bad,bad);
  }
  const early=ctx.chartsView('both','schedule','2015','jeremy');
  assert.match(early,/No records/);
  assert.doesNotMatch(early,/#analytics\/\w+\/swap/);
  ctx.initialize({...data,office:null,boxes:null});
  try{
    assert.match(ctx.chartsView('both','activity'),/No transaction and lineup records/);
  }finally{ctx.initialize(data);}
});

test('every grid cell opens its exact replay, including the diagonal and commissioner corrections',()=>{
  for(const s of logs){
    if(!s.through)continue;
    const html=ctx.chartsView(s.league,'schedule',s.year);
    const model=ctx.analyticsModel(s);
    const cells=[...html.matchAll(/class="ch-(real|flat|gain|loss)" href="#analytics\/(\w+)\/swap\/(\d+)\/(\w+)~(\w+)"[^>]*>([\d.]+)/g)];
    assert.equal(cells.length,model.rows.length**2);
    assert.equal(new Set(cells.map(m=>m[4]+'~'+m[5])).size,cells.length);
    for(const [,kind,l,y,id,opp,n] of cells){
      assert.equal(l,s.league);
      assert.equal(+y,s.year);
      const sim=ctx.analyticsReplay(model,id,opp);
      assert.equal(+n,sim.w+sim.t/2);
      assert.equal(kind,id===opp?'real':sim.delta>0?'gain':sim.delta<0?'loss':'flat');
      if(id===opp)assert.equal(sim.delta,0);
    }
  }
  const both=ctx.chartsView('both','schedule','2024');
  assert.equal(both.match(/class="ch-real" href/g).length,24);
  assert.match(both,/commissioner score adjustments/);
});

test('matrix counts finished seasons, uses the bracket and keeps every name legible at each cutoff',()=>{
  for(const f of ['both','dynasty','redraft']){
    const latest=ctx.chartsState(f,'matrix');
    for(const y of latest.years){
      const {books}=ctx.chartsState(f,'matrix',y);
      assert.ok(books.every(s=>s.year<=y&&s.results.length));
      const rows=ctx.chartsMatrixRows(books);
      assert.equal(rows.reduce((n,r)=>n+r.trips,0),6*books.length);
      assert.equal(rows.reduce((n,r)=>n+r.rings,0),books.length);
      const marks=ctx.chartsLayout(rows,Math.max(12,...books.map(s=>s.results.length)));
      for(const a of marks){
        assert.ok(a.label);
        for(const b of marks){
          if(a.avg<b.avg)assert.ok(a.y<b.y);
          if(a.rings>b.rings)assert.ok(a.radius>b.radius);
          if(a.rate>b.rate)assert.ok(a.x>b.x);
          if(a===b)continue;
          const p=a.label,q=b.label;
          assert.ok(Math.abs(p.x-q.x)>=p.w+q.w||Math.abs(p.y-q.y)>=p.h+q.h);
        }
      }
    }
  }
  const book=data.leagueHistory.find(s=>s.year===2025&&s.league==='dynasty');
  const swapped={...book,results:book.results.map(r=>({...r,place:13-r.place}))};
  const rows=ctx.chartsMatrixRows([swapped]);
  assert.equal(rows.find(r=>r.id===book.results[0].teamId).trips,1);
  const matrix=ctx.chartsView('both','matrix','2025','jeremy');
  assert.match(matrix,/8 of 16/);
  assert.match(matrix,/6\.56/);
  assert.ok(matrix.includes(ctx.museumPalette('jeremy').field));
});

test('career scoring uses actual games played, league-specific denominators, and one copy per season',()=>{
  const state=ctx.chartsState('both','career','2025','noah');
  const {hist}=state;
  assert.equal(hist.length,data.leagueHistory.filter(s=>s.year<=2025&&s.results.length).length);
  const early=hist.find(s=>s.year===2015);
  const champion=early.rows.find(r=>r.id==='jeremy');
  assert.equal(champion.w+champion.l,13);
  const r23=hist.find(s=>s.year===2023&&s.league==='redraft');
  assert.equal(r23.rows.find(r=>r.id==='noah').pf.toFixed(2),'1536.92');
  for(const s of logs.filter(s=>s.year<=2025)){
    const r=hist.find(v=>v.year===s.year&&v.league===s.league);
    const avg=s.games.reduce((n,[,,,a,b])=>n+a+b,0)/(2*s.games.length);
    assert.ok(Math.abs(r.ppg-avg)<1e-8);
  }
  assert.equal(ctx.chartsWinRates([{rows:[{id:'a',w:1,l:2,t:1}]}])[0].rate,.375);
  const html=ctx.chartsView('both','career','2025','tom');
  assert.match(html,/Tom has no regular-season games in Dynasty/);
  assert.doesNotMatch(html,/#museum\/\w+\/yearbook\/2026/);
  assert.match(html,/League average/);
});

test('activity counts acquisitions and each side of a trade once, excluding later Dynasty seasons',()=>{
  for(const s of logs){
    const v=ctx.officeData(s.league,s.year);
    const stats=ctx.chartsActivityRows(s);
    const starts=ctx.officeScore(v).starts.filter(a=>a.year===s.year&&a.add?.year===s.year&&a.week<=s.through);
    for(const type of ['trade','wire'])for(const r of stats[type]){
      const match=m=>type==='trade'?m.type==='trade':ctx.officeWireType(m.type);
      const moves=v.moves.filter(m=>match(m)&&m.owner===r.id&&m.week<=s.through&&(type==='trade'||m.adds.length));
      const games=starts.filter(a=>match(a.add)&&a.owner===r.id);
      assert.equal(r.count,moves.length);
      assert.equal(r.starts,games.length);
      assert.equal(r.used,new Set(games.map(a=>a.add.id)).size);
      assert.ok(Math.abs(r.points-games.reduce((n,a)=>n+a.points,0))<1e-8);
      assert.equal(r.rate,r.count?r.points/r.count:null);
    }
  }
  const html=ctx.chartsView('redraft','activity','2026','noah');
  assert.match(html,/No trades through Week 14/);
  assert.match(html,/Waivers & free agents · 258/);
});

test('year, owner and activity ranking controls are bound and scoped',()=>{
  nodes['ch-year']={value:'2024'};
  nodes['ch-owner']={value:'jeremy'};
  nodes['ch-measure']={value:'rate'};
  nodes['ch-boards']={};
  ctx.bindCharts('dynasty','activity','2024','jeremy');
  nodes['ch-measure'].onchange();
  assert.match(nodes['ch-boards'].innerHTML,/Pts \/ move/);
  assert.doesNotMatch(nodes['ch-boards'].innerHTML,/Redraft|NaN|Infinity/);
  nodes['ch-owner'].value='noah';
  nodes['ch-owner'].onchange();
  assert.equal(ctx.location.hash,'#charts/dynasty/activity/2024/noah');
  nodes['ch-year'].value='2023';
  nodes['ch-year'].onchange();
  assert.equal(ctx.location.hash,'#charts/dynasty/activity/2023/noah');
});
