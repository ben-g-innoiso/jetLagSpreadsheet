import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','current','archive','boxes','office','market'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const ctx=vm.createContext({});
for(const file of ['assets','office','verdicts','app'])vm.runInContext(read('src/'+file+'.js').split('async function boot(')[0],ctx);
ctx.initialize(data);
const {rows,standings}=ctx.tradeRecords('both','all');
const deal=id=>rows.find(r=>r.t.id===id);
const side=(r,id)=>r.sides.find(s=>s.id===id);
const total=(list,key)=>list.reduce((sum,v)=>sum+v[key],0);

test('each archived trade is graded once or left open for both sides',()=>{
  const seasons=[...data.archive,...data.current.seasons];
  assert.equal(rows.length,seasons.flatMap(s=>s.trades).length);
  assert.equal(standings.length,data.teams.filter(t=>t.redraftActive||t.dynastyActive).length);
  const open=rows.filter(r=>r.reason);
  assert.equal(total(standings,'open'),2*open.length);
  assert.equal(total(standings,'n'),2*(rows.length-open.length));
  assert.equal(total(standings,'w'),total(standings,'l'));
  assert.equal(total(standings,'net'),0);
  for(const r of rows){
    assert.equal(r.sides.length,2);
    if(r.reason){
      assert.equal(r.reason,'Undrafted pick');
      assert.ok(r.sides.some(s=>s.items.some(a=>a.issue==='Undrafted pick'&&a.points==null)));
      assert.ok(r.sides.every(s=>s.margin===undefined));
    }else{
      assert.equal(total(r.sides,'margin'),0);
      for(const s of r.sides){
        assert.equal(s.points,total(s.items,'points'));
        assert.equal(s.items.length,r.t.got[s.id].length);
        for(const a of s.items)for(const start of a.starts){
          assert.ok(start.week<=ctx.officeData(r.t.league,start.year).through);
          assert.ok(start.year>r.t.year||start.year===r.t.year&&start.week>=r.week);
          if(r.t.league==='redraft')assert.equal(start.year,r.t.year);
        }
      }
    }
  }
});

test('Jeremy vs Noah follows the original slot and every start through Week 14 of 2026',()=>{
  const row=deal('1228025415973490688');
  const [pick]=side(row,'jeremy').items;
  assert.equal(pick.draft.n,13);
  assert.equal(pick.draft.p,'Denzel Boston');
  assert.equal(pick.draft.id,'jeremy');
  const through2026=a=>a.starts.filter(r=>r.year<=2026).reduce((n,r)=>n+Math.round(100*r.points),0);
  assert.equal(through2026(pick),850);
  const returns=Object.fromEntries(side(row,'noah').items.map(a=>[a.pid,through2026(a)]));
  assert.deepEqual(returns,{'7588':38940,'8121':8260});
  assert.equal(through2026(pick)-returns['7588']-returns['8121'],-46350);
  assert.equal(side(ctx.tradeRecords('dynasty',2025).rows.find(r=>r.t.id===row.t.id),'jeremy').points,pick.points);
});

test('exclude a pre-trade start but include Week 1 after a second offseason trade',()=>{
  const late=deal('1022697606318858240');
  assert.equal(late.week,7);
  assert.equal(side(late,'jeremy').margin,-3700);
  assert.ok(side(late,'jeremy').items[0].starts.every(r=>r.year===2023&&r.week>7));
  const early=deal('931368814636314624');
  const back=side(early,'jeremy').items.find(a=>a.pid==='8132');
  assert.ok(back.starts.some(r=>r.year===2023&&r.week===1&&r.owner==='connor'));
});

test('missing data, ambiguous picks and extra parties never become losses or zeroes',()=>{
  const {t}=deal('1228025415973490688'),db=ctx.tradeSources();
  const key='dynasty/pick-2026-2-fuzzy';
  db.picks.set(key,null);
  assert.equal(ctx.gradeTrade(t,db).reason,'Unverified pick');
  db.seasons.delete('dynasty/2026');
  assert.equal(ctx.gradeTrade(t,db).reason,'Missing season or lineup data');
  assert.equal(ctx.gradeTrade({...t,got:{...t.got,gil:['X']}},db).reason,'Multi-team deal');
});

test('a tie uses integer hundredths and counts half a win in win percentage',()=>{
  const db=ctx.tradeSources(),{t}=deal('1022697606318858240');
  const starts=(...values)=>values.map(points=>({year:2023,week:8,points}));
  db.startsFor=()=>new Map([['7611',starts(.1,.2)],['5846',starts(.3)]]);
  const tie=ctx.gradeTrade(t,db);
  assert.equal(tie.sides[0].margin,0);
  assert.equal(tie.sides[0].points,30);
  const {standings}=ctx.tradeRecords('dynasty','all');
  assert.ok(standings.some(r=>r.t>0));
  for(const r of standings)if(r.n)assert.equal(r.rate,(r.w+r.t*.5)/r.n);
});

test('Jeremy’s 2026 second was a future pick then and follows Denzel Boston now',()=>{
  const trade=deal('1228025415973490688'),m=trade.market;
  const pick=m.packages.find(s=>s.id==='jeremy');
  assert.equal(pick.items[0].kind,'Round estimate');
  assert.equal(pick.then,357);
  assert.equal(pick.items[0].then[1],'2025-05-12');
  assert.equal(m.then.winner,'jeremy');
  assert.equal(ctx.verdictMargin(trade,'jeremy','then'),357-219-99);
  assert.equal(ctx.verdictMargin(trade,'jeremy','points'),-46350);
  const prices=structuredClone(data.market);
  prices.latest.players={'13346':['WR',1,1,979],'7588':['RB',1,1,2148],'8121':['WR',2,2,147]};
  const now=ctx.marketComparison(trade,prices);
  assert.equal(now.now.winner,'noah');
  assert.equal(now.flip,true);
  assert.equal(ctx.verdictMargin({...trade,market:now},'noah','now'),2148+147-979);
  prices.latest.players['13346'][3]=2295;
  const tie=ctx.marketComparison(trade,prices);
  assert.equal(tie.now.winner,null);
  assert.equal(tie.now.margin,0);
  assert.equal(tie.flip,false);
  delete prices.latest.players['8121'];
  const missing=ctx.marketComparison(trade,prices);
  assert.equal(missing.now,null);
  assert.equal(missing.then.winner,'jeremy');
  assert.equal(missing.flip,false);
});

test('slot prices start at the draft and a future pick can be priced while production is open',()=>{
  const draft=deal('1356846397365710848');
  const s=draft.market.packages.find(s=>s.id==='jaylos');
  assert.equal(s.items[0].kind,'2.07');
  assert.equal(s.then,255);
  const future=deal('1421252013156495360');
  assert.equal(future.market.then.winner,'jeremy');
  if(data.current.seasons[0].year===2026){
    assert.equal(future.reason,'Undrafted pick');
    assert.equal(future.market.packages.find(s=>s.id==='doorhy').now,
      data.market.trades.future['pick:2028:2'][0]+data.market.trades.future['pick:2027:2'][0]);
  }
  assert.equal(deal('870806200873336832').market.then,null);
  assert.ok(rows.filter(r=>r.t.league==='redraft').every(r=>!r.market));
});

test('all priced comparisons balance, pre-trade quotes precede the deal, and missing quotes stay open',()=>{
  for(const [date,board] of Object.entries(data.market.trades.history)){
    for(const quote of Object.values(board))if(quote){
      assert.ok(quote[1]<date&&quote[0]>0);
      assert.ok(Date.parse(date)-Date.parse(quote[1])<=15*86400000);
    }
  }
  for(const k of ['now','then']){
    const board=ctx.tradeRecords('dynasty','all',k);
    const {rows,standings}=board;
    assert.equal(total(standings,'w'),total(standings,'l'));
    assert.equal(total(standings,'net'),0);
    assert.equal(total(standings,'open'),2*rows.filter(r=>!r.market[k]).length);
    for(const row of rows){
      for(const s of row.market.packages){
        if(s.items.some(a=>!a[k]))assert.equal(s[k],null);
        else assert.equal(s[k],s.items.reduce((sum,a)=>sum+a[k][0],0));
      }
    }
  }
});
