import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(p,'utf8');
const sample=Object.fromEntries(['current','archive','leagueHistory','teams','postseason','lineups','boxes','office'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
function setup(data=sample,nodes={}){
  const ctx=vm.createContext({data,location:{},document:{getElementById:k=>nodes[k]}});
  vm.runInContext(read('src/app.js').split('boot().catch')[0],ctx);
  vm.runInContext(read('src/cross.js'),ctx);
  ctx.initialize(data);
  return ctx;
}
const ctx=setup();
const sheet=ctx.crossSheet(2026,14);
const row=id=>sheet.people.find(r=>r.id===id);

test('two-league race compares only eligible owners and uses all-play to break ties',()=>{
  assert.equal(sheet.people.length,13);
  assert.equal(sheet.board.length,11);
  assert.equal(sheet.board[0].id,'david');
  assert.equal(sheet.board[0].w,17);
  assert.equal(sheet.board[1].id,'noah');
  for(const r of sheet.board){
    assert.equal(r.w+r.l+r.t,28);
    assert.equal(r.field.w+r.field.l+r.field.t,308);
    assert.equal(r.now.w+r.now.l+r.now.t,22);
  }
  for(const id of ['gil','noah','chris'])assert.equal(row(id).now.w,19);
  assert.equal(ctx.crossCount(row('noah'),'1'),10);
  assert.equal(ctx.crossCount(row('connor'),'2'),6);
  for(const id of ['tom','fuzzy']){
    assert.equal(row(id).teams.length,1);
    assert.equal(row(id).rank,undefined);
    assert.equal(row(id).games.length,14);
    assert.equal(row(id).clashes.length,0);
  }
  const early=ctx.crossSheet(2026,1);
  assert.ok(early.board.every(r=>r.w+r.l===2&&r.games.length===2));
  assert.ok(early.clashes.every(d=>d.n===1));
});

test('shared starters and Double Agent conflicts match the 2026 audit',()=>{
  const coverage=rows=>new Set(rows.map(d=>d.id+'-'+d.n)).size;
  assert.equal(sheet.clashes.length,195);
  assert.equal(coverage(sheet.clashes),107);
  const replays=ctx.crossReplays(sheet,'bennyg');
  assert.equal(replays.length,14);
  assert.equal(coverage(replays),12);
  for(const d of replays){
    assert.equal(d.x,d.y);
    assert.ok((d.base-d.a.y)*(d.base+d.x-d.a.y)<0);
    assert.ok((d.b.x-d.against)*(d.b.x-d.against-d.x)<0);
    assert.ok(['QB','RB','WR','TE'].includes(sample.boxes.players[d.p][1]));
  }
  assert.ok(sheet.clashes.some(d=>d.x!==d.y&&!d.replay));
  assert.ok(row('nihal').shared.some(d=>d.n===14&&d.x===830&&d.y===830&&sample.boxes.players[d.p][0]==='Rome Odunze'));
  const [dj,mahomes]=replays;
  assert.equal(dj.x,1650);
  assert.equal(dj.a.y-dj.base,1010);
  assert.equal(dj.b.x-dj.against,818);
  assert.match(ctx.crossResults(dj,818),/Tie 0.00/);
  assert.match(ctx.crossResults(dj,1010),/Tie 0.00/);
  assert.equal((ctx.crossResults(dj,914).match(/Loss/g)||[]).length,2);
  assert.equal((ctx.crossResults(mahomes,979).match(/Win/g)||[]).length,2);
  assert.doesNotMatch(ctx.doubleReplay(2026,13,'bennyg'),/DJ Moore/);
});

test('score bands reconcile to adjusted team scores and respect the reporting week',()=>{
  const [d,r]=ctx.crossBands(2026,14);
  assert.equal(d.n+r.n,756);
  assert.equal(d.buckets.reduce((a,b)=>a+b.n,0),840);
  assert.equal(r.buckets.reduce((a,b)=>a+b.n,0),672);
  assert.equal(d.buckets[4].w,74);
  assert.equal(r.buckets[4].w,59);
  assert.equal(r.buckets[6].w,41);
  assert.equal(r.buckets[6].n,41);
  assert.equal(ctx.crossBands(2022,1)[0].n,6);
});

test('renders both and single leagues, handles unsafe filters and missing optional data',()=>{
  for(const {id} of sheet.people){
    const html=ctx.crossView('both',2026,14,id);
    assert.doesNotMatch(html,/NaN|undefined|Infinity/);
    assert.equal((html.match(/<h1>/g)||[]).length,1);
    assert.match(html,/Jet Lag Championship/);
    assert.equal((html.match(/class="box cr-team"/g)||[]).length,row(id).teams.length);
  }
  assert.doesNotMatch(ctx.crossView('both',2022,14,'noah'),/Jet Lag Championship|cr-replay/);
  assert.doesNotMatch(ctx.crossView('<svg>','<svg>','<svg>','<svg>'),/<svg>/);
  const older=setup({...sample,boxes:undefined,office:undefined,lineups:undefined,postseason:undefined});
  assert.equal(older.doubleReplay(2026,14,'bennyg'),'');
  assert.doesNotMatch(older.crossView('both',2026,14,'noah'),/NaN|undefined|Infinity|cr-replay/);
  older.bindCross('both',2026,14,'noah');
});

test('selector, slider and preset buttons recompute scores in both leagues',()=>{
  const node=value=>({value,setAttribute(k,v){this[k]=v;}});
  const buttons=['0','914','1650'].map(crValue=>({...node(''),dataset:{crValue}}));
  const nodes={'cr-pick':node('0'),'cr-scores':node(''),'cr-value':node(''),'cr-slider':node('1650'),'cr-replay-body':{},
    'cr-presets':{querySelectorAll:()=>buttons},'cr-owner':node('bennyg'),'cr-year':node('2026'),'cr-week':node('14')};
  const env=setup(sample,nodes);
  env.bindCross('both',2026,14,'bennyg');
  nodes['cr-presets'].onclick({target:{closest:()=>buttons[1]}});
  assert.equal(nodes['cr-value'].value,'9.14');
  assert.equal(buttons[1]['aria-pressed'],'true');
  assert.equal((nodes['cr-scores'].innerHTML.match(/Loss/g)||[]).length,2);
  nodes['cr-slider'].value=1010;
  nodes['cr-slider'].oninput();
  assert.match(nodes['cr-scores'].innerHTML,/Tie 0.00/);
  nodes['cr-pick'].value='1';
  nodes['cr-pick'].onchange();
  assert.match(nodes['cr-replay-body'].innerHTML,/15.20/);
  nodes['cr-owner'].value='tom';
  nodes['cr-owner'].onchange();
  assert.equal(env.location.hash,'#cross/both/2026/14/tom');
});
