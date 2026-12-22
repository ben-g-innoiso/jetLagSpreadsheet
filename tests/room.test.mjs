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

test('Dynasty rookie slots use official Max PF for non-playoff origins, then apply transfers',()=>{
  const s=ctx.officeData('dynasty',2026);
  const {rows}=ctx.dynastyDraftOrder(s);
  const early=['fuzzy','bennyg','doorhy','jaylos','connor','noah'];
  assert.deepEqual(Array.from(rows.slice(0,6),r=>r.id),early);
  assert.deepEqual(Array.from(rows.slice(0,6),r=>r.maxPF),[1394.20,1587.18,1876.62,1943.02,1952.62,2086.22]);
  assert.ok(rows.slice(6).every(r=>r.playoff&&r.slot===null));
  assert.equal(rows.find(r=>r.id==='chris').playoff,true);
  const {seats}=ctx.mockSetup(s);
  assert.deepEqual(Array.from(seats.slice(0,6)),early);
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

test('unresolved slots never use standings, a simulated field or missing scores as zero',()=>{
  const copy=structuredClone(data);
  const season=copy.current.seasons.find(v=>v.league==='dynasty');
  const s=ctx.officeData('dynasty',season.year);
  const row=id=>season.standings.find(r=>r.id===id);
  const order=()=>ctx.dynastyDraftOrder(s).rows;
  ctx.initialize(copy);
  try{
    row('doorhy').maxPF=row('jaylos').maxPF;
    assert.deepEqual(Array.from(order().slice(0,6),r=>r.slot),[1,2,null,null,5,6]);
    row('doorhy').maxPF=null;
    assert.ok(order().every(r=>r.slot===null));
    row('doorhy').maxPF=1800;
    season.through=13;
    assert.ok(order().every(r=>r.slot===null));
    season.through=14;
    copy.postseason.seasons.find(v=>v.year===season.year&&v.league==='dynasty').winners=[];
    assert.ok(order().every(r=>r.slot===null));
  }finally{ctx.initialize(data);}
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
