import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','archive','current','postseason','lineups','boxes','office','community','editions','market'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const ctx=vm.createContext({console});
for(const [,file] of read('src/index.html').matchAll(/<script src="\.\/([\w.]+)"><\/script>/g)){
  vm.runInContext(read('src/'+file).split('async function boot(')[0],ctx);
}
ctx.initialize(data);

test('the trophy room uses only confirmed finishes, orders the winner first and preserves archive gaps',()=>{
  for(const f of ['both','redraft','dynasty']){
    const list=ctx.museumTitles(f);
    const wins=data.leagueHistory.filter(s=>(f==='both'||s.league===f)&&s.results.some(r=>r.place===1));
    assert.equal(list.length,wins.length);
    for(const {s,id,champ,score} of list){
      const page=ctx.museumView(f,'room',s.year);
      assert.match(page,new RegExp('#museum/'+s.league+'/yearbook/'+s.year+'/'+id));
      assert.ok(page.includes(vm.runInContext('esc',ctx)(champ.finalsMVP)));
      if(score)assert.ok(page.includes(score.map(x=>x.toFixed(2)).join(' – ')));
    }
  }
  const page=ctx.museumView('redraft','room',2025);
  assert.match(page,/Jaylos 155\.14 – 82\.20 Benny G/);
  assert.doesNotMatch(page,/2025 · Dynasty champion/);
  assert.match(ctx.museumView('dynasty','room',2023),/Back-to-back/);
  assert.match(ctx.museumView('both','room',2021),/2021\* · Dynasty champion/);
  assert.match(ctx.museumView('redraft','room',2015),/Final score unavailable/);
  const g=ctx.museumTitles('redraft').find(t=>t.s.year===2025).g;
  try{
    g.winner='bennyg';
    assert.match(ctx.museumView('redraft','room',2025),/Score withheld/);
  }finally{g.winner='jaylos';}
});

test('GM standings split ties and exclude missing skills and unconfirmed seasons',()=>{
  assert.equal(ctx.gmRank(3,[1,2,3,3,null]),2.5/3);
  assert.equal(ctx.gmRank(null,[1,2,3]),null);
  assert.equal(ctx.gmRank(4,[4]),null);
  assert.equal(ctx.gmOverall([99,50,50,50,50,50]),60);
  assert.equal(ctx.gmOverall([99,null,50,50,50,50]),62);
  assert.equal(ctx.gmOverall([99,null,null,null,50,50]),null);
  for(const f of ['both','dynasty','redraft']){
    for(const r of ctx.gmTable(f)){
      assert.ok(r.overall>=50&&r.overall<=99);
      for(const record of r.log){
        assert.ok(record.s.results.some(v=>v.teamId===r.id&&v.place>0));
        assert.ok(f==='both'||record.s.league===f);
        assert.ok(record.scores.every(v=>v===null||v>=50&&v<=99));
      }
    }
  }
});

test('team grades follow actual pick owners and missing quotes stay unknown',()=>{
  const s=data.office.seasons.find(s=>s.year===data.current.seasons[0].year&&s.league==='dynasty');
  const rows=ctx.dynastyGrades(s);
  assert.equal(rows.length,Object.keys(s.rosters).length);
  const picks=rows.flatMap(r=>r.assets);
  assert.equal(picks.length,2*s.rounds*rows.length);
  assert.equal(new Set(picks.map(a=>[a.y,a.r,a.origin].join('/'))).size,picks.length);
  for(const [y,r,origin,id] of s.picks.filter(a=>a[0]<=s.year+2)){
    assert.ok(rows.find(v=>v.id===id).assets.some(a=>a.r===r&&a.y===y&&a.origin===origin));
  }
  const prices=data.market.trades.future,key='pick:'+(s.year+1)+':1',saved=prices[key];
  try{
    delete prices[key];
    for(const r of ctx.dynastyGrades(s).filter(t=>t.assets.some(a=>a.y===s.year+1&&a.r===1))){
      assert.equal(r.future,null);
      assert.equal(r.capital,null);
    }
  }finally{if(saved)prices[key]=saved;}
});

test('weekly flashbacks use past seasons and only the latest issue can reveal market outcomes',()=>{
  const st=ctx.recapState('both',2026,14);
  const html=ctx.wkArchive(st);
  assert.match(html,/David by 0.76/);
  assert.match(html,/#box\/redraft\/2023\/14\/david/);
  if(st.last===14&&data.current.seasons[0].year===2026)assert.match(html,/Reveal the winner/);
  assert.doesNotMatch(ctx.wkArchive(ctx.recapState('dynasty',2025,5)),/2026|Reveal the winner/);
  assert.doesNotMatch(ctx.wkArchive(ctx.recapState('redraft')),/Trade rewind/);
  assert.equal(ctx.wkArchive(ctx.recapState('dynasty',2022,2)),'');
});

test('historian filters by owner and league and points to individual picks and deals',()=>{
  const list=ctx.askIndex('dynasty','jeremy');
  assert.ok(ctx.askMatches(list,'Bryce Young').some(r=>r.link==='#assets/dynasty/grades/2023/jeremy/career/3'));
  assert.equal(ctx.askMatches(list,'<x>').length,0);
  const row=list.find(r=>r.key==='flips');
  assert.equal(row.link,'#verdicts/dynasty/all/jeremy/flips');
  assert.ok(!ctx.askIndex('redraft','all').some(r=>r.key==='flips'));
  for(const f of ['both','dynasty','redraft'])for(const mode of ['room','ratings','ask']){
    assert.doesNotMatch(ctx.museumView(f,mode,'<bad>','<bad>'),/<bad>|NaN|undefined|Infinity/);
  }
});

// Hold the opening field fixed even after a weekly refresh settles these games.
function openingField(t){
  const copy=structuredClone(data);
  const bracket=copy.postseason.seasons.find(s=>s.league==='dynasty'&&s.year===2026);
  for(const game of bracket.winners){
    game.winner=game.x=game.y=null;
    if(game.fromA)game.a=null;
    if(game.fromB)game.b=null;
  }
  ctx.initialize(copy);
  t.after(()=>ctx.initialize(data));
  return {copy,bracket,s:ctx.officeData('dynasty',2026)};
}

test('Dynasty rookie slots use official Max PF for non-playoff origins, then apply transfers',t=>{
  const {s}=openingField(t);
  const {rows}=ctx.dynastyDraftOrder(s);
  const early=['fuzzy','bennyg','doorhy','jaylos','connor','noah'];
  assert.deepEqual(Array.from(rows.slice(0,6),r=>r.id),early);
  assert.deepEqual(Array.from(rows.slice(0,6),r=>r.maxPF),[1394.20,1587.18,1876.62,1943.02,1952.62,2086.22]);
  assert.ok(rows.slice(6).every(r=>r.playoff&&r.slot===null));
  assert.equal(rows.find(r=>r.id==='chris').playoff,true);
  const {seats}=ctx.mockSetup(s);
  assert.deepEqual(Array.from(seats.slice(0,6)),early);
  assert.deepEqual(Array.from(seats.slice(6)),['joemass','chris','jeremy','gil','nihal','david']);
  const picks=ctx.mockOrder(s,seats);
  assert.deepEqual(Array.from(picks.slice(0,6),p=>p.id),['fuzzy','bennyg','doorhy','bennyg','fuzzy','bennyg']);
  const byYear=ctx.officePickBoard(s,'bennyg');
  assert.ok(byYear.includes('1.02 (own) · 1.04 (Jaylos) · 1.06 (Noah) · TBD (Jeremy)'));
  const tickets=ctx.offseasonPicks(s,'bennyg');
  for(const label of ['1.02 · Benny G','1.04 · Jaylos','1.06 · Noah','TBD · Jeremy'])assert.ok(tickets.includes(label));
  assert.doesNotMatch(tickets,/1\.0[789] · Jeremy/);
  assert.match(ctx.mockView(s,'bennyg'),/alphabetical placeholders/);
  assert.doesNotMatch(ctx.mockView(ctx.officeData('redraft',2026),'all'),/Max PF|placeholder[s] for practice/);
});

test('the provisional rules replay all 12 original seats in the 2026 rookie draft',t=>{
  const copy=structuredClone(data);
  const dynasty=v=>v.league==='dynasty'&&v.year===2025;
  const season=copy.archive.find(dynasty);
  const {owners,reported}=copy.lineups.seasons.find(dynasty);
  const standings=Object.entries(owners).map(([id,weeks])=>({
    id,maxPF:reported[id]??weeks.reduce((sum,w)=>sum+Math.round(w[1]*100),0)/100
  }));
  const actual=copy.current.seasons.find(s=>s.league==='dynasty').draft.filter(d=>d[1]===1).map(d=>d[5]);
  copy.current.seasons.unshift({...season,standings});
  ctx.initialize(copy);
  t.after(()=>ctx.initialize(data));
  const s=ctx.officeData('dynasty',2025);
  const order=()=>ctx.dynastyDraftOrder(s).rows;
  assert.deepEqual(Array.from(order(),r=>r.id),actual);
  assert.deepEqual(Array.from(order(),r=>r.slot),Array.from({length:12},(_,i)=>i+1));
  assert.deepEqual(Array.from(ctx.mockSetup(s).seats),actual);
  // Third and fifth place are irrelevant. The final itself overrides Max PF.
  for(const g of copy.postseason.seasons.find(dynasty).winners.filter(g=>g.place>1))g.winner=g.a===g.winner?g.b:g.a;
  assert.deepEqual(Array.from(order(),r=>r.id),actual);
  standings.find(r=>r.id==='noah').maxPF=1;
  assert.equal(order()[11].id,'noah');
  standings.find(r=>r.id==='david').maxPF=null;
  standings.find(r=>r.id==='joemass').maxPF=standings.find(r=>r.id==='jeremy').maxPF;
  assert.deepEqual(Array.from(order().slice(6),r=>r.slot),[null,null,null,null,11,12]);
});

test('playoff scenarios update traded picks locally and reset when a winner changes',t=>{
  const {s,bracket}=openingField(t);
  const picks=new Map(),games=bracket.winners;
  const render=()=>ctx.poRounds(bracket,games,picks,'winners');
  const choose=(match,winner)=>{
    const {a,b}=ctx.poResolve(games,picks).find(g=>g.match===match);
    assert.ok([a,b].includes(winner));
    picks.set(match,{a,b,winner});
  };
  assert.match(render(),/2027 rookie picks · Provisional/);
  choose(1,'joemass');
  assert.doesNotMatch(render(),/via Jeremy/);
  choose(2,'chris');
  assert.match(render(),/1\.07<\/b> Benny G via Jeremy/);
  choose(3,'david');
  choose(4,'nihal');
  choose(6,'nihal');
  assert.match(render(),/1\.11<\/b> David/);
  assert.match(render(),/1\.12<\/b> Nihal/);
  choose(2,'gil');
  assert.match(render(),/1\.08<\/b> Benny G via Jeremy/);
  assert.doesNotMatch(render(),/1\.12<\/b>/);
  assert.ok(!picks.has(4)&&!picks.has(6));
  assert.match(ctx.officePickBoard(s,'bennyg'),/TBD \(Jeremy\)/);
  assert.ok(games.every(g=>g.winner===null));
  picks.clear();
  assert.doesNotMatch(render(),/via Jeremy|Your scenario/);
  for(const [f,y,side] of [['redraft',2026,'championship'],['both',2026,'consolation'],['dynasty',2025,'championship']]){
    assert.doesNotMatch(ctx.playoffView(f,y,side),/po-rookies/);
  }
});

test('every possible 2026 title path assigns each playoff origin once, using the lower Max PF first',t=>{
  const {s,bracket}=openingField(t);
  const games=bracket.winners.filter(g=>!(g.place>1));
  const totals={chris:2036.40,gil:2143.70,jeremy:2042.54,joemass:2014.10,david:2261.56,nihal:2165.14};
  for(let mask=0;mask<32;mask++){
    const picks=new Map(),expected=[];
    for(const [i,game] of games.entries()){
      const {a,b,match}=ctx.poResolve(games,picks).find(m=>m.match===game.match);
      const winner=mask&(1<<i)?a:b;
      picks.set(match,{a,b,winner});
      expected.push(winner===a?b:a);
      if(i===4)expected.push(winner);
    }
    for(const i of [0,2])if(totals[expected[i]]>totals[expected[i+1]]){
      [expected[i],expected[i+1]]=[expected[i+1],expected[i]];
    }
    const {rows}=ctx.dynastyDraftOrder(s,ctx.poResolve(games,picks));
    assert.equal(new Set(rows.map(r=>r.id)).size,12);
    assert.deepEqual(Array.from(rows.slice(6),r=>r.id),expected);
    assert.deepEqual(Array.from(rows.slice(6),r=>r.slot),[7,8,9,10,11,12]);
  }
});

test('a settled exit pair carries through all views and rounds before the semifinals',t=>{
  const {s,bracket}=openingField(t);
  const [one,two,semiA,semiB]=bracket.winners;
  semiA.b=one.winner='joemass';
  assert.ok(ctx.dynastyDraftOrder(s).rows.slice(6).every(r=>r.slot===null));
  assert.equal(ctx.dynastyDraftOrder(s).rows.find(r=>r.id==='jeremy').status,'Round 1 exit');
  semiB.b=two.winner='gil';
  const {rows}=ctx.dynastyDraftOrder(s);
  assert.deepEqual(Array.from(rows.slice(6),r=>r.slot),[7,8,null,null,null,null]);
  assert.match(ctx.officePickBoard(s,'bennyg'),/1\.08 \(Jeremy\)/);
  assert.match(ctx.offseasonPicks(s,'bennyg'),/3\.08 · Jeremy/);
  const mock=ctx.mockOrder(s,ctx.mockSetup(s).seats);
  assert.equal(mock[7].origin,'jeremy');
  assert.equal(mock[7].id,'bennyg');
  assert.equal(mock[31].id,'bennyg');
});

test('unresolved slots never use standings, a simulated field or missing scores as zero',t=>{
  const {copy,s,bracket}=openingField(t);
  const season=copy.current.seasons.find(v=>v.league==='dynasty');
  const row=id=>season.standings.find(r=>r.id===id);
  const order=()=>ctx.dynastyDraftOrder(s).rows;
  row('doorhy').maxPF=row('jaylos').maxPF;
  assert.deepEqual(Array.from(order().slice(0,6),r=>r.slot),[1,2,null,null,5,6]);
  row('doorhy').maxPF=null;
  assert.ok(order().every(r=>r.slot===null));
  row('doorhy').maxPF=1800;
  season.through=13;
  assert.ok(order().every(r=>r.slot===null));
  season.through=14;
  bracket.winners=[];
  assert.ok(order().every(r=>r.slot===null));
});

test('practice drafts use the saved rights, keep swaps local and never pick twice',()=>{
  for(const s of data.office.seasons.filter(v=>v.year===2026)){
    const {seats,board}=ctx.mockSetup(s),pool=ctx.mockPool(board),habits=ctx.mockHabits(s);
    const order=ctx.mockOrder(s,seats);
    assert.ok(pool.length>=order.length);
    if(s.league==='dynasty'){
      for(const [y,r,origin,id] of s.picks.filter(a=>a[0]===s.year+1)){
        assert.equal(order.find(v=>v.round===r&&v.origin===origin).id,id);
      }
    }else assert.equal(order[11].id,order[12].id);
    const i=order.findIndex(v=>v.id!==order[0].id),old=order[i].id;
    assert.equal(ctx.mockSwap(order,0,i,1),false);
    assert.ok(ctx.mockSwap(order,0,i,0));
    assert.equal(order[0].id,old);
    assert.notEqual(ctx.mockOrder(s,seats)[0].id,old);
    const odds=ctx.mockOdds(pool,order.slice(0,3),habits,()=>0);
    assert.equal(odds.get(pool[2]),0);
    assert.equal(odds.get(pool[3]),100);
    const picks=order.map(v=>pool.splice(ctx.mockChoice(pool,v,habits),1)[0].player);
    assert.equal(new Set(picks).size,order.length);
  }
  assert.equal(ctx.mockPool('QB Player\nWR player'),null);
  assert.equal(ctx.mockPool('invalid'),null);
});

test('championship card exports keep the title, MVP, asterisk and verified final together',()=>{
  for(const {s,id,champ,score} of ctx.museumTitles('both')){
    const html=ctx.museumView(s.league,'cards',s.year,id);
    const art=html.match(/<svg id="mu-art"[\s\S]+?<\/svg>/)[0];
    assert.ok(art.includes(String(s.year)+(s.year===2021?'*':'')+'  /  '+s.league.toUpperCase()+' CHAMPION'));
    assert.ok(art.includes(champ.finalsMVP.split(' - ')[0].toUpperCase()));
    assert.ok(art.includes(score?score.map(x=>x.toFixed(2)).join(' – '):'FINAL SCORE UNAVAILABLE'));
    assert.doesNotMatch(art,/href=|<image|undefined|NaN/);
    assert.match(html,/Save PNG/);
  }
  assert.doesNotMatch(ctx.museumView('dynasty','cards',2025,'jaylos'),/Championship card/);
});

test('sent pick history follows the two 2023 firsts, including the one traded back to Jeremy',()=>{
  const list=ctx.askIndex('both','bennyg');
  const sent=list.find(r=>r.key==='sent');
  assert.match(sent.details,/#assets\/dynasty\/grades\/2023\/jeremy\/career\/3">Bryce Young/);
  assert.match(sent.details,/#assets\/dynasty\/grades\/2023\/jaylos\/career\/5">C.J. Stroud/);
  assert.match(sent.details,/#assets\/dynasty\/tree\/878149167435046912/);
  assert.ok(!ctx.askIndex('redraft','bennyg').some(r=>r.key==='sent'));
  assert.ok(ctx.askMatches(ctx.askIndex('both','all'),'Who drafted Bryce Young?').some(a=>a.key==='pick-dynasty-2023-3'));
});

test('opponents factor their past picks into the same round and the same league only',()=>{
  const s=data.office.seasons.find(v=>v.year===2026&&v.league==='dynasty');
  const habits=ctx.mockHabits(s);
  const picks=[...data.current.seasons,...data.archive].filter(v=>v.league==='dynasty'&&v.year>=2023&&v.year<=2026)
    .flatMap(v=>v.draft).filter(p=>p[2]==='bennyg');
  assert.equal(habits.bennyg.n,picks.length);
  assert.equal(habits.bennyg.rounds[1].QB,picks.filter(p=>p[1]===1&&p[4]==='QB').length);
  const pool=ctx.mockPool('WR First\nQB Second'),seat={id:'bennyg',round:1};
  assert.equal(ctx.mockChoice(pool,seat,{},()=>.5),0);
  assert.equal(ctx.mockChoice(pool,seat,{bennyg:{rounds:{1:{QB:3}}}},()=>.5),1);
  assert.equal(ctx.mockChoice(pool,seat,{bennyg:{rounds:{2:{QB:3}}}},()=>.5),0);
});

test('the Dynasty mock shares real scoring, market depth and team outlook with the league pages',()=>{
  const s=ctx.officeData('dynasty',2026),habits=ctx.mockHabits(s);
  const {needs,outlook}=habits.fuzzy;
  assert.equal(outlook,ctx.dynastyGrades(s).find(t=>t.id==='fuzzy').outlook);
  assert.equal(needs.QB.required,2);
  assert.equal(needs.TE.required,1);
  const prices=s.rosters.fuzzy.filter(pid=>data.boxes.players[pid]?.[1]==='QB')
    .map(pid=>data.market.latest.players[pid]?.[3]).filter(Number.isFinite).sort((a,b)=>b-a);
  assert.equal(needs.QB.starter,prices[1]??null);
  assert.equal(needs.RB.rank,12);
  assert.equal(needs.WR.rank,12);
  assert.equal(needs.RB.avg.toFixed(2),'6.34');
  assert.ok(needs.RB.need>needs.QB.need);
  for(const h of Object.values(habits))for(const group of Object.values(h.needs)){
    assert.ok(group.need>=0&&group.need<=1);
  }
  const pool=ctx.mockPool(ctx.mockSetup(s).board);
  const html=ctx.mockReadout(pool,{id:'fuzzy',slot:'1.01',round:1},habits,{});
  assert.match(html,/Auto-pick odds · 1.01/);
  assert.match(html,/Why these odds for Fuzzy/);
  assert.doesNotMatch(html,/NaN|Infinity|undefined/);
});

test('the five Dynasty factors affect selection weights and history stops at three',()=>{
  const seat={id:'a',round:1},pool=ctx.mockPool('QB First\nRB Second\nWR Third');
  const profile={rounds:{1:{}},outlook:'Incomplete',needs:{}};
  for(const p of pool)profile.needs[p.pos]={pos:p.pos,need:.5,required:1};
  const weights=()=>ctx.mockWeights(pool,seat,{a:profile});
  const base=weights();
  assert.ok(Math.abs(base[1]/base[0]-Math.exp(-1/3))<1e-10);
  profile.needs.RB.need=1;
  assert.ok(weights()[1]>weights()[0]);
  profile.needs.QB.required=2;
  assert.ok(weights()[0]>base[0]);
  profile.rounds[1].WR=3;
  const boosted=weights()[2];
  assert.ok(boosted>base[2]);
  profile.rounds[1].WR=8;
  assert.equal(weights()[2],boosted);
  profile.outlook='Building';
  const rebuild=weights();
  profile.outlook='Contender';
  assert.ok(weights()[1]>rebuild[1]&&weights()[0]<rebuild[0]);
  pool.push({pos:'QB'});
  assert.ok(weights()[0]<base[0]*Math.exp(10*(2/3-1/2)/15));
});

test('drafted needs follow pick holders through trades and undo, without changing other teams',()=>{
  const s=ctx.officeData('dynasty',2026),habits=ctx.mockHabits(s);
  const pool=ctx.mockPool('QB One\nRB Two\nWR Three');
  const order=ctx.mockOrder(s,ctx.mockSetup(s).seats);
  assert.ok(ctx.mockSwap(order,0,1,0));
  const seat=order[0],other=order[1];
  assert.equal(seat.id,'bennyg');
  const drafted=ctx.mockDrafted(order,[pool[0]]);
  const before=ctx.mockWeights(pool,seat,habits);
  const after=ctx.mockWeights(pool,seat,habits,drafted);
  assert.ok(after[0]<before[0]);
  assert.equal(after[1],before[1]);
  assert.deepEqual(ctx.mockWeights(pool,other,habits,drafted),ctx.mockWeights(pool,other,habits));
  assert.deepEqual(ctx.mockWeights(pool,seat,habits,ctx.mockDrafted(order,[])),before);
  assert.equal(ctx.mockNeed(habits.bennyg.needs.QB,drafted.bennyg),habits.bennyg.needs.QB.need*.35);
});

test('each availability trial carries forward existing and simulated picks independently',()=>{
  const pool=ctx.mockPool('QB First\nQB Second\nRB Third\nWR Fourth\nTE Fifth');
  const seat={id:'a',round:1},habits={a:{rounds:{},needs:{}}};
  for(const {pos} of pool)habits.a.needs[pos]={pos,need:1,required:1};
  const drafted={a:{TE:1}},remaining=pool.slice(1);
  const chance=(counts)=>{
    const w=ctx.mockWeights(remaining,seat,habits,counts);
    return w[0]/w.reduce((a,b)=>a+b);
  };
  const first=chance(drafted),second=chance({a:{TE:1,QB:1}});
  assert.ok(first>second);
  let calls=0;
  const hits=ctx.mockOdds(pool,[seat,seat],habits,()=>calls++%2?(first+second)/2:0,drafted);
  assert.equal(calls,200);
  assert.equal(hits.get(pool[0]),0);
  assert.equal(hits.get(pool[1]),100);
  assert.equal(hits.get(pool[2]),0);
  assert.deepEqual(drafted,{a:{TE:1}});
  assert.equal(pool.length,5);
});

test('missing market prices stay neutral and Redraft keeps its original selection curve',t=>{
  ctx.initialize({...data,market:null});
  t.after(()=>ctx.initialize(data));
  const h=ctx.mockHabits(ctx.officeData('dynasty',2026));
  assert.equal(h.fuzzy.needs.QB.starter,null);
  assert.ok(Number.isFinite(h.fuzzy.needs.QB.need));
  assert.equal(h.fuzzy.outlook,'Incomplete');
  const red=ctx.mockHabits(ctx.officeData('redraft',2026));
  assert.equal(red.bennyg.needs,undefined);
  const seat={id:'bennyg',round:1},pool=ctx.mockPool('RB One\nQB Two');
  const w=ctx.mockWeights(pool,seat,red,{bennyg:{RB:2}});
  assert.equal(w[0],1+.45*Math.min(3,red.bennyg.rounds[1]?.RB||0));
});
