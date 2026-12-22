import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {moveWeek} from '../scripts/office.mjs';

const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['current','archive','leagueHistory','teams','boxes','office'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const nodes={},ctx=vm.createContext({document:{getElementById:id=>nodes[id]},location:{hash:''}});
for(const file of ['office','app'])vm.runInContext(read('src/'+file+'.js').split('async function boot(')[0],ctx);
ctx.initialize(data);
test('moves use completion week, exclude private identifiers and preserve unknown bids',()=>{
  assert.equal(moveWeek(2026,'2026-04-01'),1);
  assert.equal(moveWeek(2026,'2026-09-15'),1);
  assert.equal(moveWeek(2026,'2026-09-16'),2);
  assert.equal(moveWeek(2024,'2024-09-11'),2);
  const raw=read('data/office.json');
  for(const t of data.teams)if(t.sleeperUserId)assert.ok(!raw.includes(t.sleeperUserId));
  assert.equal(data.office.seasons.length,9);
  for(const s of data.office.seasons){
    assert.equal(Object.keys(s.rosters).length,12);
    const snap=[...data.current.seasons,...data.archive].find(t=>t.league===s.league&&t.year===s.year);
    for(const t of snap.trades){
      const received=s.moves.filter(m=>m.type==='trade'&&m.id===t.id);
      assert.deepEqual(new Set(received.map(m=>m.owner)),new Set(Object.keys(t.got)));
      for(const m of received)assert.equal(m.adds.length,t.got[m.owner].filter(a=>!Array.isArray(a)).length);
    }
    for(const [i,m] of s.moves.entries()){
      assert.ok(s.rosters[m.owner]);
      if(i)assert.ok(m.date>=s.moves[i-1].date);
      assert.equal(moveWeek(s.year,m.date),m.week);
      for(const pid of [...m.adds,...m.drops])assert.ok(data.boxes.players[pid]);
      if(m.type==='free_agent')assert.equal(m.bid,0);
    }
  }
  assert.match(ctx.officeView('redraft','wire',2023),/Unknown/);
  assert.ok(ctx.officeData('redraft',2023).moves.some(m=>m.type==='waiver'&&m.bid===null));
});
test('every nonempty starter has one acquisition, regular-season totals exclude bench and playoffs',()=>{
  const cents=n=>Math.round(n*100);
  for(const s of data.office.seasons){
    const b=ctx.officeScore(s),box=ctx.boxSeason(s.league,s.year);
    const r=b.starts.filter(row=>row.year===s.year);
    let count=0;
    for(const [i,group] of box.weeks.slice(0,s.through).entries())for(const [owner,players] of Object.entries(group)){
      const lineup=players.slice(0,box.slots.length).filter(a=>a[0]!=='0');
      count+=lineup.length;
      const actual=r.filter(t=>t.week===i+1&&t.owner===owner);
      assert.equal(actual.length,lineup.length);
      assert.equal(actual.reduce((n,t)=>n+cents(t.points),0),lineup.reduce((n,v)=>n+cents(v[1]),0));
      for(const t of actual){
        assert.ok(t.add&&t.add.owner===owner&&t.add.pid===t.pid);
        assert.ok(t.add.year<s.year||t.add.year===s.year&&t.add.week<=t.week);
      }
    }
    assert.equal(r.length,count);
    assert.equal(b.adds.flatMap(a=>a.starts.filter(v=>v.year===s.year)).length,count);
  }
});
test('a second pickup resets attribution and four-week production',()=>{
  const b=ctx.officeScore(ctx.officeData('redraft',2026));
  const spells=b.adds.filter(r=>r.pid==='5849'&&r.owner==='nihal');
  assert.equal(spells[0].type,'free_agent');
  assert.equal(spells[1].type,'waiver');
  assert.equal(spells[0].starts.map(v=>v.week).join(','),'4,5');
  assert.equal(spells[0].four,spells[0].starts[0].points);
  assert.equal(spells[1].starts.map(v=>v.week).join(','),'7,8');
  const pick=ctx.officePickups('dynasty',2026,14).find(r=>r.pid==='12472');
  assert.equal(pick.owner,'bennyg');
  assert.equal(pick.points,22.7);
  assert.equal(pick.week,14);
});
test('future picks use original owners, regrades resolve selections and keep future picks open',()=>{
  const html=ctx.officeView('dynasty','picks',2026,'bennyg');
  assert.match(html,/Max PF/);
  assert.doesNotMatch(html,/reverse of the regular-season standings/);
  assert.match(html,/pick-2027-1-jeremy/);
  assert.match(html,/controls 4 firsts/);
  assert.match(ctx.officeView('dynasty','review',2026),/Open/);
  assert.match(ctx.officeView('dynasty','review',2022),/Bryce Young/);
  assert.match(ctx.officeView('redraft','review',2026),/No completed trades/);
});
test('all modes render and guard malformed routes, missing data and controls',()=>{
  for(const f of ['redraft','dynasty','both']){
    for(const mode of ['picks','build','needs','class','tenure','drops','undrafted','wire','review','moves','__proto__']){
      const html=ctx.officeView(f,mode,'"><img src=x>','<script>');
      assert.doesNotMatch(html,/NaN|Infinity|undefined|<img|<script>/);
      assert.equal(html.match(/<h1>/g).length,1);
    }
    ctx.bindOffice(f);
  }
  nodes['of-page']={dataset:{route:'office/redraft/wire',season:'2026'}};
  nodes['of-owner']={value:'bennyg'};
  nodes['of-year']={value:'2024'};
  ctx.bindOffice('redraft');
  nodes['of-year'].onchange();
  assert.equal(ctx.location.hash,'office/redraft/wire/2024/bennyg');
  const rows=[{dataset:{kind:'waiver'},textContent:'Benny G'},{dataset:{kind:'free_agent'},textContent:'Gil'}];
  nodes['of-log']={querySelectorAll:()=>rows};
  nodes['of-search']={value:'BENNY'};
  nodes['of-type']={value:'all'};
  ctx.bindOffice();
  nodes['of-search'].oninput();
  assert.deepEqual(rows.map(r=>r.hidden),[false,true]);
  ctx.initialize({...data,office:null});
  assert.match(ctx.officeView('dynasty'),/unavailable/);
  ctx.initialize(data);
});
test('a return requires the actual sender and an active acquisition',()=>{
  const [hit]=ctx.officeReturns('dynasty',2026,14);
  assert.equal(hit.owner,'jaylos');
  assert.equal(hit.from,'bennyg');
  assert.equal(hit.points,16.2);
  assert.equal(ctx.officeReturns('redraft',2026,14).length,0);
  for(const r of ctx.officeReturns('dynasty',2026)){
    const s=ctx.officeData('dynasty',r.tradeYear);
    assert.ok(s.moves.some(m=>m.id===r.trade&&m.owner===r.from&&m.drops.includes(r.pid)));
    assert.ok(s.moves.some(m=>m.id===r.trade&&m.owner===r.owner&&m.adds.includes(r.pid)));
    const snap=[...data.current.seasons,...data.archive].find(t=>t.league==='dynasty'&&t.year===r.year);
    assert.ok(snap.games.some(([week,a,b])=>week===r.week&&[a,b].includes(r.owner)&&[a,b].includes(r.from)));
  }
});
