import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','archive','current','boxes','office','lineups','market'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const seasons=[...data.archive,...data.current.seasons];
const lookup=(league,y)=>seasons.find(s=>s.league===league&&s.year===y);
function setup(snapshot){
  const ctx=vm.createContext({});
  for(const file of ['assets','draftvalue','app'])vm.runInContext(read('src/'+file+'.js').split('async function boot(')[0],ctx);
  ctx.initialize(snapshot);
  return ctx;
}
const ctx=setup(data);

test('weekly medians use position across all starters and credit bench production separately',()=>{
  const seats=new Map([['a','QB'],['b','QB'],['c','QB'],['d','QB'],['e','WR'],['f','WR'],['g','TE']]);
  const rows=ctx.draftWeek({
    x:[['a',14],['b',18.01],['c',33],['g',15]],
    y:[['e',5],['f',7],['d',16]]
  },2,seats);
  assert.equal(rows.get('c').median,1601);
  assert.equal(rows.get('c').start,false);
  assert.equal(rows.get('c').value,1699);
  assert.equal(rows.get('a').value,0);
  assert.equal(rows.get('f').median,600);
  assert.equal(rows.get('g').value,undefined);
  assert.equal(ctx.draftWeek({x:[['a',0],['a',0]]},1,seats),null);
  assert.equal(ctx.draftWeek({x:[['a',null]]},1,seats),null);
});

test('a real second-round pick follows the player across owners and seasons without postseason leakage',()=>{
  const season=lookup('dynasty',2025);
  const p=ctx.draftReport(season).rows.find(a=>a.pick===13);
  assert.equal(p.owner,'bennyg');
  assert.equal(p.player,'Matthew Golden');
  const through26=p.log.filter(r=>r.year<=2026);
  assert.equal(through26.length,28);
  assert.ok(through26.every(r=>r.week<=14));
  assert.equal(through26.filter(r=>r.start).length,9);
  assert.ok(through26.filter(r=>r.start).every(r=>r.id==='gil'));
  const peak=through26.find(r=>r.week===9&&r.year===2026);
  assert.deepEqual([peak.points,peak.median,peak.value],[2740,900,1840]);
  assert.equal(through26.reduce((n,r)=>n+r.value,0),9610);
  const first=ctx.draftReport(season,'first').rows.find(a=>a.pick===13);
  assert.equal(first.value,490);
  assert.equal(first.starts,0);
  assert.equal(first.grade,'F');
  if(data.current.seasons[0].year===2026){
    assert.equal(p.grade,'A');
    assert.equal(p.hits,10);
    assert.equal(p.own,0);
    assert.equal(p.peers.reduce((n,r)=>n+r.value,0),45893);
    assert.equal(p.delta,9610-Math.round(45893/12));
  }
  const other=ctx.draftReport(lookup('redraft',2025)).rows.find(r=>r.pid===p.pid);
  assert.ok(other.log.every(r=>r.year===2025));
  assert.equal(other.starts,2);
});

test('slot comparisons exclude self, apply a common spread and flag insufficient peers and zero spread',()=>{
  const rows=Array.from({length:16},(_,i)=>({pick:i+1,value:i*10,owner:i%2?'a':'b'}));
  const report=ctx.draftBenchmarks(rows);
  const p=report.rows[7];
  assert.equal(p.peers.length,12);
      assert.ok(Number.isInteger(p.delta));
      assert.equal(p.value-p.expected,p.delta);
  assert.ok(!p.peers.includes(rows[7]));
  assert.deepEqual(Array.from(p.peers,a=>a.pick),[7,9,6,10,5,11,4,12,3,13,2,14]);
  assert.equal(p.grade,'C');
  const missing=ctx.draftBenchmarks(rows.slice(0,12));
  assert.ok(missing.rows.every(p=>p.grade==='—'&&p.delta===null));
  assert.ok(missing.classes.every(o=>o.grade==='—'&&!o.n&&o.delta===null));
  assert.ok(ctx.draftBenchmarks(rows.map(r=>({...r,value:0}))).rows.every(p=>p.grade==='—'));
  assert.deepEqual([1,1/3,0,-1/3,-1,null].map(ctx.draftMark),['A','B','C','D','F','—']);
});

test('coverage and owner totals reconcile across all archived drafts',()=>{
  for(const season of seasons){
    const report=ctx.draftReport(season);
    assert.equal(report.rows.length,season.draft.length);
    for(const p of report.rows){
      assert.ok(p.log.every(g=>g.year>=season.year&&g.year<=report.end&&g.week<=lookup(season.league,g.year).through));
      assert.ok(p.own<=p.starts);
      if(p.log.length<4)assert.equal(p.grade,'—');
      if(p.issue)continue;
      assert.equal(p.peers.length,12);
      assert.ok(Number.isInteger(p.delta));
      assert.equal(p.value-p.expected,p.delta);
      assert.ok(p.peers.every(q=>q.pick!==p.pick&&!q.issue));
      assert.equal(p.value,p.log.reduce((n,r)=>n+Math.max(0,r.points-r.median),0));
      assert.ok(p.grade!=='A'||p.hits>0);
    }
    for(const c of report.classes){
      const list=report.rows.filter(p=>p.owner===c.id&&!p.issue);
      assert.equal(c.n,list.length);
      if(!c.n)continue;
      const total=list.reduce((n,p)=>n+p.delta,0);
      assert.equal(total,c.delta);
      assert.equal(c.grade,ctx.draftMark(total/report.spread/Math.sqrt(list.length)));
    }
  }
});

test('missing seasons, weeks and player IDs cannot quietly turn into failed picks',()=>{
  const copy=structuredClone(data),s=lookup('dynasty',2025),testCtx=setup(copy);
  const ledger=copy.office.seasons.find(v=>v.year===2025&&v.league==='dynasty');
  const id=Object.keys(ledger.draft).find(k=>ledger.draft[k]===13);
  delete ledger.draft[id];
  const row=testCtx.draftReport(s).rows.find(r=>r.pick===13);
  assert.equal(row.issue,'Unverified selection');
  assert.equal(row.grade,'—');
  const box=copy.boxes.seasons.find(v=>v.year===2026&&v.league==='dynasty');
  delete box.weeks[0].jeremy;
  assert.equal(testCtx.draftReport(s),null);
  assert.ok(testCtx.draftReport(s,'first'));
  copy.boxes.seasons=copy.boxes.seasons.filter(b=>b!==box);
  assert.equal(testCtx.draftReport(s),null);
});

test('grades share a pick, keep the original comparison and expose the box-score evidence',()=>{
  const url=mode=>ctx.assetsView('dynasty','grades','2025','bennyg',mode,'13');
  const report=url('career');
  assert.match(report,/Matthew Golden/);
  assert.match(report,/#box\/dynasty\/2026\/9\/gil/);
  assert.match(report,/#assets\/dynasty\/grades\/2025\/bennyg\/first\/13/);
  assert.match(report,/12 nearby picks/);
  assert.doesNotMatch(url('first'),/#box\/dynasty\/2026/);
  assert.match(url('original'),/class="ax-pick" open/);
  assert.match(url('original'),/peer average/);
  for(const f of ['redraft','dynasty','both']){
    const html=ctx.assetsView(f,'grades','2025','bennyg','career');
    assert.match(html,/Class grades/);
    assert.doesNotMatch(html,/undefined|NaN|Infinity/);
    assert.doesNotMatch(ctx.assetsView(f,'grades','2025','all','<img>','<img>'),/<img>/);
  }
});

test('Bryce Young has separate rookie, multi-year, current starter and market results',()=>{
  const season=lookup('dynasty',2023);
  const rookie=ctx.draftReport(season,'first').rows[2];
  assert.deepEqual([rookie.pid,rookie.hits,rookie.value,rookie.expected,rookie.grade],['9228',1,340,3553,'F']);
  const yearOne=ctx.assetsView('dynasty','grades','2023','jeremy','first','3');
  assert.match(yearOne,/2023 rookie year only/);
  assert.doesNotMatch(yearOne,/Superflex trade value|Stats Guy Fantasy|league lineups/);
  const toDate=ctx.assetsView('dynasty','grades','2023','jeremy','career','3');
  assert.match(toDate,/Superflex trade value/);
  assert.match(toDate,/Data from Stats Guy Fantasy/);
  assert.match(toDate,/May 21, 2023[\s\S]*QB11[\s\S]*#22 overall[\s\S]*3,141/);
  const {asOf,players}=data.market.latest;
  const latestDate=new Date(asOf).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  assert.ok(toDate.includes(latestDate));
  if(players['9228']){
    const [pos,rank,overall,price]=players['9228'];
    const latest=toDate.split('Latest</small>')[1];
    assert.ok(latest.includes(pos+rank)&&latest.includes('#'+overall+' overall')&&latest.includes(price.toLocaleString('en-US')));
  }
  if(data.current.seasons[0].year===2026){
    const pick=ctx.draftReport(season).rows[2];
    assert.deepEqual([pick.player,pick.grade,pick.value,pick.expected,pick.delta],['Bryce Young','D',9870,18614,-8744]);
    assert.match(toDate,/To date D · 2023 rookie year F/);
    assert.match(toDate,/2026 · QB7 in league lineups/);
    assert.match(toDate,/246.18 pts in 13 starts · 18.94 per start/);
    assert.match(toDate,/total starter points through Week 14/);
    assert.equal(pick.log.filter(g=>g.year===2026&&g.value>0).length,9);
  }
});

test('only Dynasty to date shows price history, with no price imputation or change to production',()=>{
  const league=(f,mode)=>ctx.assetsView(f,'grades','2023','all',mode);
  const redraft=ctx.assetsView('redraft','grades','2023','joemass','career','177');
  assert.match(redraft,/dv-form/);
  assert.doesNotMatch(redraft,/Stats Guy Fantasy|dv-quote|2026 ·|Superflex trade value/);
  for(const html of [league('dynasty','first'),league('dynasty','original'),league('redraft','career')]){
    assert.doesNotMatch(html,/Stats Guy Fantasy|dv-quote|dv-form/);
  }
  for(const f of ['dynasty','both']){
    const view=league(f,'career');
    assert.equal((view.match(/Data from Stats Guy Fantasy/g)||[]).length,1);
    assert.doesNotMatch(view,/undefined|NaN|Infinity/);
  }
  const snapshot=structuredClone(data);
  delete snapshot.market.latest.players['9228'];
  const noQuote=setup(snapshot);
  const detail=c=>c.assetsView('dynasty','grades','2023','jeremy','career','3');
  assert.match(detail(noQuote),/Latest[\s\S]*No quote/);
  const noPrices=setup({...snapshot,market:null});
  assert.doesNotMatch(detail(noPrices),/Superflex trade value/);
  const report=c=>JSON.stringify(c.draftReport(lookup('dynasty',2023)).classes);
  assert.equal(report(ctx),report(noQuote));
  assert.equal(report(ctx),report(noPrices));
});

test('every recorded pick has a breakdown with correct league, coverage, links and draft neighbors',()=>{
  for(const s of seasons){
    const report=ctx.draftReport(s);
    const first=ctx.draftReport(s,'first');
    for(const [i,p] of report.rows.entries()){
      const html=ctx.draftReceipt(s,p,report,'career',report.end>s.year?first.rows[i].grade:null);
      assert.ok(p.pid);
      assert.ok(html.includes('draft/'+s.league+'/'+s.year));
      assert.ok(html.includes('players/'+s.league+'/'+p.pid));
      assert.equal(html.includes('Superflex trade value'),s.league==='dynasty');
      assert.equal(html.includes('Ungraded'),!!p.issue);
      assert.equal(html.includes('Weekly scores and box scores'),p.log.length>0);
      assert.equal(html.includes('‹ Previous'),i>0);
      assert.equal(html.includes('Next · #'),i<report.rows.length-1);
      assert.doesNotMatch(html,/undefined|NaN|Infinity/);
    }
  }
});
