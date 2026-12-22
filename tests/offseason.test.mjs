import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','archive','current','office','boxes'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const nodes={},ctx=vm.createContext({document:{getElementById:k=>nodes[k]},location:{hash:''}});
for(const file of ['offseason','assets','office','museum','app'])vm.runInContext(read('src/'+file+'.js').split('async function boot(')[0],ctx);
ctx.initialize(data);
const modes={dynasty:['window','picks','rookies','trees','evolution'],redraft:['board','whatif','tendencies','wire']};
const cents=x=>Math.round(100*x);
test('each route handles missing controls, hostile selectors and archive gaps',()=>{
  const bad='"><script>alert(1)</script>';
  for(const [l,options] of Object.entries(modes)){
    for(const mode of [...options,'constructor','__proto__',bad]){
      for(const [y,id] of [[bad,bad],[2023,'bennyg']]){
        const html=ctx.offseasonView(l,mode,y,id);
        assert.equal(html.match(/<h1>/g).length,1);
        assert.doesNotMatch(html,/undefined|NaN|Infinity|<script|<img/);
        assert.ok(html.includes(`data-route="offseason/${l}/${options.includes(mode)?mode:options[0]}"`));
      }
    }
  }
  assert.doesNotMatch(ctx.offseasonView(bad,bad,bad,bad),/<script/);
  ctx.bindOffseason();
  ctx.initialize({...data,office:null});
  try{assert.match(ctx.offseasonView('both'),/unavailable/);}
  finally{ctx.initialize(data);}
});
test('the live pick ledger has one entry per slot and owners carry consistent colors',()=>{
  const s=ctx.officeData('dynasty',2026),{years,picks}=ctx.offseasonCapital(s);
  for(const y of years){
    const row=picks.filter(p=>p.y===y);
    assert.equal(new Set(row.map(p=>p.r+'/'+p.origin)).size,s.rounds*Object.keys(s.rosters).length);
    assert.equal(row.length,48);
  }
  for(const [y,r,k,id] of s.picks)assert.equal(picks.find(p=>p.y===y&&p.r===r&&p.origin===k).id,id);
  assert.equal(picks.filter(p=>p.y===2027&&p.id==='bennyg'&&p.r===1).length,4);
  assert.match(ctx.offseasonView('dynasty','picks',2022,'bennyg'),/pick-2027-1-jeremy/);
  const html=ctx.offseasonView('dynasty','window',2022,'bennyg');
  assert.ok(html.includes(ctx.museumPalette('bennyg').field));
  assert.match(html,/Rebuilding/);
  assert.match(html,/Patrick Mahomes/);
});
test('roster evolution compares snapshots and rookie rates close after the regular season',()=>{
  const s=ctx.officeData('dynasty',2023),before=ctx.officeData('dynasty',2022).rosters.bennyg;
  const html=ctx.offseasonView('dynasty','evolution',2023,'bennyg');
  const kept=before.filter(p=>s.rosters.bennyg.includes(p)).length;
  assert.ok(html.includes(kept+' retained · '+(s.rosters.bennyg.length-kept)+' in · '+(before.length-kept)+' out'));
  assert.doesNotMatch(html,/Ashton Jeanty/);
  const ledger=ctx.offseasonView('dynasty','rookies',2023);
  const picks=ctx.officeScore(s).adds.filter(a=>a.type==='draft'&&a.year<=s.year&&ctx.officeData('dynasty',a.year).rookies.includes(a.pid));
  assert.equal(ledger.match(/>Hit<\/b>/g).length,picks.filter(a=>a.starts.filter(v=>v.year===a.year).length>=7).length);
  const through=s.through;
  try{s.through=10;assert.match(ctx.offseasonView('dynasty','rookies',2023),/Pending/);}
  finally{s.through=through;}
});
test('trade trees follow later packages once per side and respect historical cutoffs',()=>{
  const branch=y=>{
    const s=ctx.officeData('dynasty',y),index=ctx.offseasonTrades(s);
    return ctx.offseasonBranches(s,index,index.trades.find(t=>t.id==='873684896168816640'));
  };
  const early=branch(2022),late=branch(2026);
  assert.equal(cents(early[0].total),9878);
  assert.match(early[1].html,/Future pick/);
  assert.doesNotMatch(early[1].html,/Patrick Mahomes/);
  assert.equal(late[1].html.match(/Patrick Mahomes/g).length,1);
  assert.match(late[1].html,/Shared return counted above/);
  assert.match(late[0].html,/Tyler Warren/);
  for(const side of late){
    const dollars=[...side.html.matchAll(/<b>(-?[0-9.]+)<\/b> pts/g)].map(m=>cents(Number(m[1])));
    assert.equal(dollars.reduce((a,b)=>a+b,0),cents(side.total));
  }
});
test('every redraft conserves picks, positions and regular-season points without filling missing scores',()=>{
  for(const s of data.office.seasons.filter(v=>v.league==='redraft')){
    const rows=ctx.offseasonBoardRows(s),replay=ctx.offseasonRedistribute(rows);
    assert.equal(rows.length,Object.keys(s.draft).length);
    assert.equal(new Set(replay.map(r=>r.next.pid)).size,rows.length);
    const weeks=ctx.boxSeason('redraft',s.year).weeks.slice(0,s.through);
    const last=new Map();
    for(const {p,next,delta} of replay){
      const scores=weeks.flatMap(w=>Object.values(w).flat().filter(([pid])=>pid===p.pid).map(([,n])=>n));
      assert.equal(p.n,scores.length);
      assert.equal(p.pos,next.pos);
      if(!scores.length){assert.equal(p.pts,null);assert.equal(delta,null);assert.equal(next,p);continue;}
      assert.equal(cents(p.pts),scores.reduce((a,b)=>a+cents(b),0));
      assert.ok((last.get(p.pos)??Infinity)>=next.pts);
      last.set(p.pos,next.pts);
    }
    assert.equal(replay.reduce((n,r)=>n+cents(r.delta),0),0);
  }
});
test('FAAB uses positive winning bids only, separates missing bids and ignores postseason adds',()=>{
  const early=ctx.offseasonWireRows(ctx.officeData('redraft',2024));
  assert.ok(early.teams.every(t=>t.rate===null));
  assert.ok(early.teams.some(t=>t.unknown>0));
  const {teams,adds}=ctx.offseasonWireRows(ctx.officeData('redraft',2026));
  assert.ok(adds.every(a=>a.week<=14&&a.starts.every(v=>v.week<=14)));
  assert.ok(teams.every((t,i)=>i===0||teams[i-1].rate>=t.rate));
  for(const t of teams){
    const bids=adds.filter(a=>a.owner===t.k&&a.bid>0);
    assert.equal(t.spent,bids.reduce((n,a)=>n+a.bid,0));
    assert.equal(cents(t.points),bids.reduce((n,a)=>n+cents(a.points),0));
  }
});
test('draft filters combine and the trade selector reloads a verified transaction',()=>{
  nodes['os-page']={dataset:{route:'offseason/redraft/board',year:'2025'}};
  nodes['os-year']={value:'2025'};
  nodes['os-owner']={value:'bennyg'};
  nodes['os-round']={value:'2'};
  nodes['os-position']={value:'RB'};
  nodes['os-search']={value:'PLAYER'};
  nodes['os-results']={};
  const row=r=>({dataset:{osRound:r},querySelectorAll:()=>[{dataset:{osPos:'RB'},textContent:'Player'}]});
  const rows=[row('1'),row('2')];
  nodes['os-board']={querySelectorAll:()=>rows};
  nodes['os-trade']={value:'873684896168816640'};
  nodes['os-returns']={};
  ctx.bindOffseason();
  nodes['os-year'].onchange();
  assert.equal(ctx.location.hash,'offseason/redraft/board/2025/bennyg');
  nodes['os-search'].oninput();
  assert.deepEqual(rows.map(r=>r.hidden),[true,false]);
  assert.equal(nodes['os-results'].textContent,'1 pick');
  nodes['os-page'].dataset.route='offseason/dynasty/trees';
  nodes['os-owner'].value='all';
  nodes['os-trade'].onchange();
  assert.equal(ctx.location.hash,'offseason/dynasty/trees/2025/all/873684896168816640');
  assert.match(ctx.offseasonView('dynasty','trees','2025','all','873684896168816640'),/Justin Fields/);
});
test('one-pick alternatives cannot use an earlier, missing or out-of-position choice',()=>{
  const s=ctx.officeData('redraft',2026),rows=ctx.offseasonBoardRows(s);
  const p=rows.find(r=>r.owner==='bennyg'),later=ctx.offseasonAlternatives(rows,p);
  assert.ok(later.length>1);
  assert.ok(later.every(q=>q.pick>p.pick&&q.n&&q.pos===p.pos));
  nodes['os-page']={dataset:{route:'offseason/redraft/whatif',year:'2026'}};
  nodes['os-owner']={value:'bennyg'};
  nodes['os-from']={value:String(p.pick)};
  nodes['os-to']={};
  nodes['os-change']={};
  ctx.bindOffseason();
  nodes['os-from'].onchange();
  assert.ok(nodes['os-change'].innerHTML.includes(ctx.playerName(later[0].pid)));
  assert.equal(nodes['os-to'].innerHTML.match(/<option/g).length,later.length);
  nodes['os-to'].value=String(later[1].pick);
  nodes['os-to'].onchange();
  assert.ok(nodes['os-change'].innerHTML.includes(ctx.playerName(later[1].pid)));
  nodes['os-to'].value='<script>';
  nodes['os-to'].onchange();
  assert.match(nodes['os-change'].innerHTML,/No later pick/);
});
