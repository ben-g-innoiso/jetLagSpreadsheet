import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','current','archive','postseason'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const nodes={},hashes=[];
const ctx=vm.createContext({document:{getElementById:id=>nodes[id]},location:{},window:{history:{replaceState:(a,b,hash)=>hashes.push(hash)}}});
for(const k of ['museum','analytics','race','rewind','app'])vm.runInContext(read('src/'+k+'.js').split('async function boot(')[0],ctx);
ctx.initialize(data);

test('the sixth seed reflects the whole points race, even after a head-to-head loss',()=>{
  const original=JSON.stringify(data);
  const dynasty=ctx.rewindView('dynasty',2026,14,'chris');
  assert.match(dynasty,/Chris by <em>17\.74/);
  assert.match(dynasty,/Joemass moved into the top five\. Chris trailed Noah by 14\.18/);
  assert.match(dynasty,/\+95\.4 pp/);
  assert.match(dynasty,/4\.6% → 100\.0%/);
  assert.match(dynasty,/#race\/dynasty\/2026\/14\/chris/);
  assert.match(dynasty,/--rw-trim:#7ad6ff/);
  const redraft=ctx.rewindView('redraft',2026,14);
  assert.match(redraft,/Jeremy by <em>25\.18/);
  assert.match(redraft,/Benny G beat Jeremy by 6\.40/);
  assert.match(redraft,/#race\/redraft\/2026\/14\/jeremy/);
  assert.equal(JSON.stringify(data),original);
});

test('scores and bracket changes beyond the cutoff do not alter HTML, even on a cold cache',()=>{
  const args=['redraft',2025,5,'jeremy'];
  const page=ctx.rewindView(...args);
  assert.equal(page.match(/class="rw-mark"/g).length,5);
  const copy=structuredClone(data);
  const s=copy.archive.find(v=>v.league==='redraft'&&v.year===2025);
  for(const g of s.games)if(g[0]>5){g[3]=999.99;g[4]=0;}
  for(const g of copy.postseason.seasons.find(v=>v.league===s.league&&v.year===s.year).winners){
    g.winner=g.a;g.x=999.99;g.y=0;
  }
  try{
    ctx.initialize(copy);
    assert.equal(ctx.rewindView(...args),page);
    s.games[0][3]+=100;
    ctx.initialize(copy);
    assert.notEqual(ctx.rewindView(...args),page);
  }finally{ctx.initialize(data);}
});

test('replays share draws across owners, use the official scores and match league power',()=>{
  const c=ctx.rewindConfig('redraft',2024,11,'david');
  const f=ctx.rewindFrame(c);
  const scores=ctx.officialScores(data.archive.find(s=>s.year===2024&&s.league==='redraft')).games.filter(g=>g[0]<=11);
  const power=ctx.analyticsModel({through:11,games:scores}).rows;
  const m=ctx.raceModel(c);
  for(const r of f.rows){
    const t=m.teams.find(v=>v.id===r.id);
    assert.equal(r.pf,scores.reduce((n,[,a,b,x,y])=>n+Math.round(100*(a===r.id?x:b===r.id?y:0)),0));
    assert.equal(r.powerRank,power.findIndex(p=>p.id===r.id)+1);
    assert.equal(r.play,t.play/m.draws);
    assert.equal(r.title,t.title/m.draws);
  }
  assert.equal(f,ctx.rewindFrame(ctx.rewindConfig('redraft',2024,11,'noah')));
});

test('bracket updates narrow the title field through Week 17 without moving the regular standings',()=>{
  const frames=ctx.rewindTimeline(ctx.rewindConfig('dynasty',2025,17,'noah'));
  for(const [i,f] of frames.slice(13).entries()){
    assert.equal(f.official,true);
    assert.equal(f.rows.filter(t=>t.field).length,6);
    assert.equal(f.rows.filter(t=>t.bye).length,2);
    assert.equal(f.rows.filter(t=>t.title>0).length,[6,4,2,1][i]);
    assert.equal(f.rows.filter(t=>t.status==='Champion').length,i===3?1:0);
    assert.equal(f.byId.noah.powerRank,frames[13].byId.noah.powerRank);
    assert.equal(f.byId.noah.pf,frames[13].byId.noah.pf);
    assert.ok(Math.abs(f.rows.reduce((n,r)=>n+r.title,0)-1)<1e-10);
  }
  assert.equal(frames.at(-1).byId.noah.titleLabel,'100.0%');
  assert.match(ctx.rewindView('dynasty',2025,17),/Champion ·/);
  assert.doesNotMatch(ctx.rewindView('dynasty',2025,15),/Champion ·/);
});

test('hash inputs, partial schedules and first-week boundaries are safe',()=>{
  const hostile='"><img src=x>';
  for(const v of ['__proto__','constructor','NaN',hostile]){
    const page=ctx.rewindView(v,v,v,v);
    assert.doesNotMatch(page,/undefined|NaN|Infinity|<img|<script|__proto__|constructor/);
    assert.equal(page.match(/<h1>/g).length,1);
    ctx.bindRewind(v,v,v,v);
  }
  const page=ctx.rewindView('redraft',2023,1);
  assert.match(page,/Opening week/);
  assert.match(page,/Weekly swings start in Week 2/);
  assert.doesNotMatch(page,/one point higher|Biggest swings/);
  const copy=structuredClone(data);
  const s=copy.current.seasons.find(s=>s.league==='dynasty');
  s.through=1;s.schedule=s.games.slice(6).map(g=>g.slice(0,3));s.games=s.games.slice(0,6);
  copy.postseason.seasons=copy.postseason.seasons.filter(p=>p.year!==s.year);
  try{
    ctx.initialize(copy);
    assert.match(ctx.rewindView('dynasty',s.year),/max="1" step="1" value="1" disabled/);
    s.schedule.pop();
    assert.match(ctx.rewindView('dynasty',s.year),/complete 14-week schedule/);
  }finally{ctx.initialize(data);}
});

test('range, arrow buttons, owner selection and week links update in place and preserve the route',()=>{
  for(const k of ['body','range','controls','year','owner','prev','next','label'])nodes['rw-'+k]={};
  ctx.bindRewind('dynasty',2026,14,'chris');
  nodes['rw-prev'].onclick();
  assert.equal(hashes.at(-1),'#rewind/dynasty/2026/13/chris');
  assert.match(nodes['rw-body'].innerHTML,/Joemass by <em>72\.06/);
  nodes['rw-owner'].value='joemass';
  nodes['rw-owner'].onchange();
  assert.equal(hashes.at(-1),'#rewind/dynasty/2026/13/joemass');
  nodes['rw-range'].value='1';
  nodes['rw-range'].oninput();
  assert.equal(nodes['rw-prev'].disabled,true);
  assert.equal(nodes['rw-label'].textContent,'Week 1');
  nodes['rw-next'].onclick();
  assert.equal(hashes.at(-1),'#rewind/dynasty/2026/2/joemass');
  const click=dataset=>nodes['rw-body'].onclick({target:{closest:()=>({dataset})},preventDefault(){}});
  click({rwWeek:'14'});click({rwOwner:'jeremy'});
  assert.equal(hashes.at(-1),'#rewind/dynasty/2026/14/jeremy');
  assert.equal(nodes['rw-owner'].value,'jeremy');
  assert.equal(nodes['rw-range'].value,'14');
  click({rwOwner:'<img>'});click({rwWeek:'-1'});
  assert.equal(hashes.at(-1),'#rewind/dynasty/2026/14/jeremy');
  nodes['rw-year'].value='2025';nodes['rw-year'].onchange();
  assert.equal(ctx.location.hash,'rewind/dynasty/2025/14/jeremy');
});
