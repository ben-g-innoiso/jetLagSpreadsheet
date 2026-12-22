import {validateInsider} from '../scripts/insider.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','current','archive','lineups','postseason','boxes','office','community','editions','market'].map(k=>[k,JSON.parse(read(`data/${k}.json`))]));
const node=()=>({value:'',focus(){},classList:{toggle(){}},setAttribute(){},getAttribute(){return 'false'}});
const ids=['content','menu','nav','sectionNav','archiveFormats','archivePartner','freshness','year','first','second','results','filterOwner','search','snapshot'];
const nodes=Object.fromEntries(ids.map(k=>[k,node()]));
nodes.snapshot.textContent=JSON.stringify(data);
const ctx=vm.createContext({location:{hash:''},window:{scrollTo(){},addEventListener(){}},document:{getElementById:id=>nodes[id]},console});
for(const [,file] of read('src/index.html').matchAll(/<script src="\.\/([\w.]+)"><\/script>/g))vm.runInContext(read('src/'+file),ctx);
const render=hash=>{
  ctx.location.hash='#'+hash;
  nodes.filterOwner.value=nodes.year.value='all';nodes.search.value='';
  ctx.route();
  const html=nodes.content.innerHTML;
  assert.doesNotMatch(html,/undefined|NaN|Infinity|could not load/);
  return html;
};
test('only the two named leagues and their approved seasons',()=>{
  const approved={dynasty:'1312482000380108800',redraft:'1389344537117220864'};
  assert.deepEqual(data.current.seasons.map(s=>s.league).sort(),['dynasty','redraft']);
  for(const s of data.current.seasons){
    const season=data.leagueHistory.find(r=>r.year===s.year&&s.league===r.league);
    assert.equal(season.sleeperLeagueId,approved[s.league]);
    const stats=ctx.allPlay(s);
    assert.equal(stats.length,12);
    for(const t of s.standings){
      const r=stats.find(a=>a.id===t.id);
      assert.equal(r.w,t.w);assert.equal(r.l,t.l);assert.equal(r.t,t.t);
      assert.equal(Math.round(r.pf*100),Math.round(t.pf*100));
      const pa=s.games.reduce((sum,[,a,b,x,y])=>sum+(a===t.id?y:b===t.id?x:0),0);
      assert.equal(Math.round(pa*100),Math.round(t.pa*100));
    }
  }
  assert.match(render('home'),/Rome Odunze Breakout Year\?/);
  assert.match(render('home'),/Jet lag so no/);
});
test('archive integrity and all-play totals',()=>{
  const trades=new Set();
  for(const s of [...data.archive,...data.current.seasons]){
    const roster=new Set(data.teams.filter(o=>o[s.league+'Active']).map(o=>o.id));
    for(let w=1;w<=s.through;w++){
      const week=s.games.filter(g=>g[0]===w);
      assert.equal(week.length,6);
      assert.deepEqual(new Set(week.flatMap(g=>[g[1],g[2]])),roster);
    }
    assert.ok(Math.abs(ctx.allPlay(s).reduce((a,r)=>a+r.luck,0))<1e-6);
    for(const t of s.trades){
      assert.ok(!trades.has(t.id));trades.add(t.id);
      for(const [id,items] of Object.entries(t.got)){
        assert.ok(roster.has(id)&&items.length);
        for(const v of items)assert.ok(Array.isArray(v)?roster.has(v[2]):typeof v==='string'&&v.length);
      }
    }
    for(const [pick,round,id,name] of s.draft)assert.ok(pick&&round&&roster.has(id)&&name);
  }
});
test('owner filters recalculate totals and omit open seasons',()=>{
  for(const [format,record] of [['both','64–89'],['dynasty','23–47'],['redraft','41–42']]){
    assert.ok(render('team/bennyg/'+format).includes(record));
  }
  assert.match(render('team/fuzzy/redraft'),/No completed/);
  assert.doesNotMatch(render('history/both'),/2026 Dynasty/);
  for(const t of data.teams)for(const f of ['dynasty','redraft','both'])render(`team/${t.id}/${f}`);
});
test('all ordered pairings reverse correctly in every format',()=>{
  const active=data.teams.filter(t=>t.dynastyActive||t.redraftActive).map(t=>t.id);
  let total=0;
  for(const f of ['dynasty','redraft','both'])for(const a of active)for(const b of active)if(a!==b){
    const p=ctx.pair(a,b,f),q=ctx.pair(b,a,f);
    assert.equal(p.length,q.length);p.forEach((g,i)=>assert.equal(g.x,q[i].y));
    if(f==='both')total+=p.length;
    render(`compare/${a}/${b}/${f}`);
  }
  assert.equal(total/2,[...data.archive,...data.current.seasons].reduce((a,s)=>a+s.games.length,0));
  assert.equal(ctx.pair('fuzzy','tom','both').length,0);
  assert.match(render('compare/bennyg/noah/dynasty'),/DeVonta Smith/);
});
test('navigation, draft and trade search, and empty states',()=>{
  for(const page of ['home','owners','compare','records','analytics','trades','draft','history','about']){
    for(const f of ['dynasty','redraft','both'])render(page+'/'+f);
  }
  render('draft/dynasty');nodes.search.value='Jeanty';nodes.search.oninput();
  assert.match(nodes.results.innerHTML,/Ashton Jeanty/);
  assert.match(nodes.results.innerHTML,/>1 pick</);
  nodes.search.value='missing-name-123';nodes.search.oninput();
  assert.match(nodes.results.innerHTML,/No matching picks/);
  render('trades/redraft');nodes.year.value='2026';nodes.year.onchange();
  assert.doesNotMatch(nodes.results.innerHTML,/Dynasty/);
  assert.doesNotMatch(render('team/%3cimg%3e'),/<img/);
});
test('standings sort by points without changing rank or game order',()=>{
  for(const s of data.current.seasons){
    const rows=ctx.standings(s,'pf',-1).split('<tbody>')[1].split('</tr>');
    const sorted=[...s.standings].sort((a,b)=>b.pf-a.pf||a.rank-b.rank);
    for(const [i,t] of sorted.entries()){
      assert.ok(rows[i].includes(`#team/${t.id}/${s.league}`));
      assert.ok(rows[i].includes(`<td>${t.rank}</td>`));
      const form=[...rows[i].matchAll(/class="form([WLT])"/g)].map(m=>m[1]);
      const expected=[];
      for(let w=s.through-4;w<=s.through;w++){
        const [,a,,x,y]=s.games.find(([week,a,b])=>week===w&&(t.id===a||t.id===b));
        const margin=t.id===a?x-y:y-x;
        expected.push(margin===0?'T':margin>0?'W':'L');
      }
      assert.deepEqual(form,expected);
    }
  }
});
test('weekly results open the correct Matchup Center in the selected league',()=>{
  for(const s of data.current.seasons){
    const other=s.league==='dynasty'?'redraft':'dynasty';
    const table=render('standings/'+s.league);
    assert.ok(table.includes(`id="rank-${s.league}"`));
    assert.ok(!table.includes(`id="rank-${other}"`));
    for(let w=1;w<=s.through;w++){
      const html=render(`home/${s.league}/${w}`);
      assert.equal(render(`scores/${s.league}/${s.year}/${w}`),html);
      const cards=html.match(/<a href="#match\/[^"]+" title="Compare [^"]+">.*?<\/a>/g)??[];
      assert.equal(cards.length,6);
      for(const [,a,b,x,y] of s.games.filter(g=>g[0]===w)){
        const card=cards.find(c=>c.includes(`#match/${s.league}/${s.year}/${w}/${a}"`));
        assert.ok(card,`${s.league} W${w} ${a} vs ${b}`);
        assert.deepEqual([...card.matchAll(/<b>(.*?)<\/b>/g)].map(m=>m[1]),[x.toFixed(2),y.toFixed(2)]);
      }
    }
  }
});

test('each recap stops at the selected week and ends on the verified season record',()=>{
  for(const raw of [...data.archive,...data.current.seasons]){
    const s=ctx.officialScores(raw);
    const final=data.leagueHistory.find(t=>t.league===s.league&&t.year===s.year);
    for(let w=1;w<=s.through;w++){
      const {board,lines}=ctx.issue(s,w);
      assert.equal(board.length,12);
      assert.ok(lines.length>=3);
      assert.ok(board.every(r=>r.w+r.l+r.t===w));
      const played=s.games.filter(g=>g[0]<=w);
      assert.equal(board.reduce((a,b)=>a+b.pts,0),played.reduce((a,g)=>a+Math.round(g[3]*100)+Math.round(g[4]*100),0));
      const page=render(`recaps/${s.league}/${s.year}/${w}`);
      assert.ok(page.includes(`Standings after Week ${w}`));
      if(w===s.through)for(const r of board){
        const v=final.results.find(t=>t.teamId===r.id)||s.standings.find(t=>t.id===r.id);
        assert.deepEqual([r.w,r.l],[v.wins??v.w,v.losses??v.l],`${s.year} ${s.league} ${r.id}`);
      }
    }
  }
  const season=data.archive.find(s=>s.league==='redraft'&&s.year===2024);
  assert.equal(season.adjustments.length,6);
  assert.ok(render('about').includes('Original'));
});
test('combined rivalries only add completed championship bracket games',()=>{
  const expected=data.postseason.seasons.flatMap(s=>s.winners.filter(g=>g.winner));
  let count=0;
  const ids=data.teams.filter(t=>t.dynastyActive||t.redraftActive).map(t=>t.id);
  for(const a of ids)for(const b of ids)if(a<b){
    const po=ctx.pair(a,b,'both','playoffs');
    const all=ctx.pair(a,b,'both','all');
    assert.equal(all.length,ctx.pair(a,b,'both').length+po.length);
    assert.ok(po.every(g=>g.playoff&&g.winner&&g.a===a&&g.b===b));
    count+=po.length;
  }
  assert.equal(count,expected.length);
});
test('public deep links open their intended views, including the mobile partner filter',()=>{
  for(const hash of ['playoffs/both/2026','lineups/both','hall/both','assets/redraft/grades/2026/bennyg',
    'assets/dynasty/tree/873684896168816640','assets/dynasty/player/pick-2023-1-jeremy','compare/bennyg/noah/both/all']){
    assert.ok(render(hash).includes('<h1>'),hash);
  }
  assert.match(render('analytics/redraft/swap/2026/bennyg~noah'),/Simulated<\/small><b>8–6/);
  assert.match(render('analytics/redraft/swap/2026/bennyg~tom'),/Simulated<\/small><b>4–10/);
  nodes.nwOwner=node();nodes.nwYear=node();nodes.nwPartner=node();
  assert.match(render('network/both/all/bennyg~jaylos'),/nwPartner/);
  nodes.nwPartner.value='noah';nodes.nwPartner.onchange();
  assert.equal(ctx.location.hash,'network/both/all/bennyg~noah');
});

test('the Week 14 issue ties each story to its box, player, playoff race or transaction',()=>{
  const issue=render('recaps/both/2026/14');
  assert.match(issue,/DJ Moore won Ben a game/);
  assert.match(issue,/10\.10.*8\.18/);
  assert.match(issue,/W13 · Noah \+14.18/);
  assert.match(issue,/Chris \+17.74/);
  assert.match(issue,/Jeremy \+25.18/);
  assert.match(issue,/1417630657970012160/);
  assert.match(issue,/Fairbairn · 16.20/);
  assert.match(issue,/Raheim Sanders · 22.70/);
  assert.equal((issue.match(/class="wk-game"/g)||[]).length,12);
  assert.match(render('recaps/both/2026/13'),/Mahomes left a window/);
  assert.match(render('cross/both/2026/15/bennyg'),/First-round bye/);
  assert.match(render('cross/both/2025/17/noah'),/Title game/);
  assert.match(render('preview/both/2026/15'),/141\.56/);
  assert.match(render('preview/both/2026/15'),/Jeremy 5|Joemass 5|Jeremy 2–5/);
  assert.match(render('recaps/redraft/2026/14'),/Jeremy lost by 6.40/);
  for(const slug of ['office/redraft/wire','office/dynasty/picks','race/dynasty/2026/14','club/both/picks/2026/15','museum/both/yearbook/2025','box/redraft/2026/14/jeremy','players/both/4983','cross/both/2026/14/bennyg']){
    assert.match(render(slug),/<h1>/);
  }
});
test('settled playoff issues use the official winner even in lower-score-advances games',()=>{
  for(const s of data.postseason.seasons){
    for(const w of [15,16,17]){
      const matches=[...s.winners,...s.losers].filter(g=>g.week===w);
      if(!matches.length||matches.some(g=>!g.winner))continue;
      const rows=ctx.wkGames(s,w);
      assert.equal(rows.length,matches.length);
      const html=render(`recaps/${s.league}/${s.year}/${w}`);
      for(const g of matches){
        const m=rows.find(r=>r.match===g.match&&[g.a,g.b].includes(r.a));
        assert.equal(m.a,g.winner);
        assert.equal(m.x,g.a===g.winner?g.x:g.y);
        if(m.lower)assert.ok(m.x<=m.y);
        assert.ok(html.includes(`#box/${s.league}/${s.year}/${w}/${m.a}`));
      }
      if(w===17)assert.match(html,/Season wrap/);
      else assert.doesNotMatch(html,/wins the title/);
    }
  }
});
test('preview pages ignore every score from kickoff onward, including the eventual champion',()=>{
  for(const s of data.postseason.seasons.filter(b=>b.year===2025)){
    const snap=data.archive.find(r=>r.year===s.year&&r.league===s.league);
    for(const w of [1,7,14,15,16,17]){
      const path=`preview/${s.league}/${s.year}/${w}`;
      const original=render(path),mutations=[];
      try{
        for(const row of snap.games.filter(g=>g[0]>=w)){
          const before=row.slice();
          mutations.push(()=>row.splice(0,row.length,...before));row[3]=4200;row[4]=4300;
        }
        for(const g of [...s.winners,...s.losers].filter(g=>g.week>=w)){
          const before={...g};
          mutations.push(()=>Object.assign(g,before));
          g.winner=g.b;g.x=4200;g.y=4300;
        }
        ctx.initialize(data);
        assert.equal(render(path),original);
      }finally{mutations.forEach(reset=>reset());ctx.initialize(data);}
    }
  }
});
test('unsettled playoff games never produce a recap and issue numbers are validated',()=>{
  const s=data.postseason.seasons.find(b=>b.year===2025&&b.league==='redraft');
  const match=s.losers.find(g=>g.week===16),result=match.winner;
  try{
    match.winner=null;
    assert.equal(ctx.recapState('both',2025,17).w,15);
    assert.equal(ctx.recapState('both',2025,17,true).w,16);
    const html=render('recaps/both/2025/15');
    assert.doesNotMatch(html,/wins the title|wins Redraft/);
    assert.match(html,/First-round byes/);
  }finally{match.winner=result;}
  for(const path of ['recaps','preview','cross','club','office','race','box','players','museum']){
    assert.doesNotMatch(render(`${path}/both/<bad>/NaN/<bad>`),/<bad>/);
  }
});

test('Doubleheader uses both approved brackets, same-week scores and earlier games only',()=>{
  const list=ctx.deskDoubles(ctx.recapState('both',2026,15,true));
  assert.deepEqual(Array.from(list.filter(t=>t.titleGames===2),t=>t.id),['joemass','jeremy']);
  const [joe,jeremy]=list;
  assert.deepEqual({...joe.totals},{sweep:3,split:10,loss:1,tie:0});
  assert.deepEqual({...jeremy.totals},{sweep:3,split:5,loss:6,tie:0});
  assert.deepEqual(Array.from(jeremy.log.filter(g=>g.kind==='sweep'),g=>g.week),[7,8,9]);
  assert.equal(joe.log.find(r=>r.kind==='loss').week,13);
  assert.match(render('double/both/2026/15/joemass'),/Jeremy in Dynasty and Connor in Redraft/);
  assert.match(render('double/both/2026/15/bennyg'),/doesn’t have two games/);
  assert.match(render('double/both/2022/3'),/Only one league/);
  assert.match(render('double/both/2025/1'),/No earlier regular/);
  for(const y of [2023,2024,2025,2026]){
    for(let w=1;w<=(y===2026?15:17);w++){
      for(const t of ctx.deskDoubles(ctx.recapState('both',y,w,true))){
        assert.equal(t.log.length,Math.min(14,w-1));
        for(const r of t.log){
          assert.ok(r.week<w);
          for(const v of r.games){
            const s=[...data.archive,...data.current.seasons].find(s=>s.year===y&&v.l===s.league);
            const g=ctx.officialScores(s).games.find(g=>g[0]===r.week&&g.slice(1,3).includes(t.id));
            assert.equal(v.home.v,g[g[1]===t.id?3:4]);
          }
        }
      }
    }
  }
});
test('the weekly desk uses a genuine single swap, ranks and approved guest and preseason calls',()=>{
  const html=render('recaps/both/2026/14');
  for(const label of ['Butterfly Effect','Doubleheader','Pain Index','Grudge Report','Stat of the Week','Stock Up / Stock Down','Fraud Watch'])assert.ok(html.includes(label));
  assert.match(html,/Week 12.*Justice Hill over DJ Moore.*Jaylos takes Chris’s spot/);
  assert.match(html,/#box\/dynasty\/2026\/12\/jaylos/);
  assert.doesNotMatch(render('recaps/both/2026/2').split('ds-stories')[1].split('</section>')[0],/Week 12|Week 14|W14 ·/);
  assert.doesNotMatch(render('recaps/redraft/2026/14'),/Doubleheader/);
  assert.match(ctx.wkReceipts([{league:'redraft',year:2026,week:2,guestName:'A <B>',guest:'chris',high:'chris'}]),/A &lt;B&gt; · 1 of 1 correct/);
  const entry={name:'Guest',league:'dynasty',year:2026,lockedAt:'2026-08-01',field:['jeremy','joemass','gil','chris','nihal','david']};
  try{
    data.community.preseason=[entry];
    ctx.initialize(data);
    assert.equal(ctx.deskPreseason(ctx.recapState('both',2026,13)),'');
    assert.match(ctx.deskPreseason(ctx.recapState('both',2026,14)),/Guest · Dynasty · 6\/6/);
    entry.lockedAt='2026-11-01';
    assert.equal(ctx.deskPreseason(ctx.recapState('both',2026,14)),'');
  }finally{delete data.community.preseason;ctx.initialize(data);}
});
test('local favorite falls back to memory, honors explicit owner links and resets',()=>{
  assert.match(render('home'),/Choose your team/);
  try{
    assert.equal(ctx.clubSave('favorite','jeremy'),false);
    assert.equal(ctx.deskFavorite(),'jeremy');
    assert.match(render('home'),/--team:#11563b;--stripe:#ffd526/);
    assert.match(render('home'),/#wrapped\/both\/2026\/jeremy/);
    assert.match(render('cross/both'),/value="jeremy" selected/);
    assert.match(render('cross/both/2026/14/joemass'),/value="joemass" selected/);
    for(const t of data.teams.filter(o=>o.dynastyActive||o.redraftActive)){
      ctx.clubSave('favorite',t.id);
      assert.ok(render('home').includes(`#wrapped/both/2026/${t.id}`));
      for(const l of ['redraft','dynasty'])render(`home/${l}`);
    }
    ctx.clubSave('favorite','<script>');
    assert.equal(ctx.deskFavorite(),'');
    assert.doesNotMatch(render('home'),/<script>/);
  }finally{ctx.clubSave('favorite','');}
  assert.match(render('home'),/Choose your team/);
});
test('new features can be reached through the main router with missing or hostile parameters',()=>{
  for(const k of ['double','match','rewind','charts','offseason','legends','wrapped']){
    assert.match(render(k),/<h1>/);
    assert.match(nodes.sectionNav.innerHTML,new RegExp('#'+k+'/'));
    assert.doesNotMatch(render(`${k}/redraft/<bad>/NaN/<bad>`),/<bad>/);
  }
});

test('career radar rewards better finishes and paired scoring charts use shared seasons',()=>{
  const chart=render('compare/jeremy/joemass/both');
  assert.match(chart,/Career radar/);
  assert.match(chart,/ds-chart-year/);
  assert.match(chart,/Weekly points through Week/);
  for(const f of ['dynasty','redraft','both']){
    const axes=ctx.deskCareer('jeremy','joemass',f);
    for(const tag of ['Finish','Reg. rank']){
      const [left,right]=axes.find(t=>t.short===tag).scores;
      if(left.raw!==right.raw)assert.equal(Number(left.raw)<Number(right.raw),left.fraction>right.fraction);
    }
  }
  assert.doesNotMatch(render('compare/fuzzy/tom/both'),/ds-chart-year/);
});

test('first visit offers an owner before the cover and My week never assumes a team',()=>{
  const home=render('home');
  assert.ok(home.indexOf('id="ds-team"')>0 && home.indexOf('id="ds-team"')<home.indexOf('class="hero'));
  assert.doesNotMatch(home,/home-fold|More to explore|League honors/);
  const links=markup=>Array.from(markup.matchAll(/<a [^>]*>([^<]+)<\/a>/g),m=>m[1]);
  assert.deepEqual(links(nodes.nav.innerHTML),['Home','Game Day','Teams','Trades','Draft','Stats','Museum']);
  assert.deepEqual(links(nodes.sectionNav.innerHTML),['My Week','Standings','Scores','Playoffs']);
  assert.match(render('home/both/3'),/#recaps\/both\/2026\/3/);
  render('insider/both');
  assert.deepEqual(links(nodes.sectionNav.innerHTML),['Insider','Deals','Grades','Partners','Trade trees']);
  const first=render('cross/both/2026/15');
  assert.match(first,/Choose your team/);
  assert.doesNotMatch(first,/value="bennyg" selected|class="cr-head"/);
  assert.match(render('cross/both/2026/14/jeremy'),/value="jeremy" selected/);
  assert.match(render('cross/both/2026/14/missing'),/Choose your team/);
});

test('opening-round home shows the confirmed field in both and single league views',()=>{
  if(ctx.recapState('both',2026).w!==14)return;
  for(const format of ['both','dynasty','redraft']){
    const home=render('home/'+format);
    const links=[...home.matchAll(/class="wk-fixture" href="([^"]+)"/g)].map(m=>m[1]);
    const expected=data.postseason.seasons.filter(s=>s.year===2026&&(format==='both'||s.league===format))
      .flatMap(s=>s.winners.filter(g=>g.week===15).map(g=>'#match/'+s.league+'/2026/15/'+g.a));
    assert.deepEqual(links.sort(),expected.sort());
    assert.equal(home.includes('17.74 points ahead of Noah'),format!=='redraft');
    assert.equal(home.includes('25.18 points ahead of Benny G'),format!=='dynasty');
    assert.match(home,/top five/i);
  }
});

test('trade records support league, owner, year, sorting and deep links to counted starts',()=>{
  const board=render('verdicts/both');
  assert.match(board,/Owner standings/);
  assert.match(board,/#verdicts\/both\/all\/jeremy\/worst/);
  assert.match(render('team/jeremy/both'),/#verdicts\/both\/all\/jeremy/);
  render('trades/dynasty/2025/jeremy');
  assert.match(nodes.sectionNav.innerHTML,/#verdicts\/dynasty\/2025\/jeremy/);
  assert.match(render('assets/dynasty/tree/1228025415973490688'),/#verdicts\/dynasty\/all\/all\/1228025415973490688/);
  const report=render('verdicts/both/all/jeremy/worst');
  assert.match(report,/Jeremy’s trade record/);
  assert.match(report,/Worst first/);
  assert.match(report,/Denzel Boston/);
  assert.match(report,/Deal &amp; box scores/);
  assert.match(render('verdicts/dynasty/2025/jeremy/best'),/value="best" selected/);
  assert.match(render('verdicts/redraft/2023/jeremy'),/Rhamondre Stevenson/);
  assert.match(render('verdicts/redraft/2022'),/No trades in this selection/);
  const page=render('verdicts/both/all/jeremy/1228025415973490688');
  assert.match(page,/#box\/dynasty\/2026\/\d+\/jeremy/);
  assert.match(page,/2026 R2 \(Fuzzy\)/);
  assert.match(page,/href="#assets\/dynasty\/tree\/1228025415973490688"/);
  assert.doesNotMatch(page,/Rhamondre Stevenson/);
  assert.match(render('verdicts/redraft/nope/constructor/nope'),/Owner standings/);
});

test('draft search and trade links open the exact selection, including a traded pick',()=>{
  render('draft/both/all/all//2000');
  const archive=nodes.results.innerHTML;
  for(const s of [...data.archive,...data.current.seasons])for(const [n,,owner] of s.draft){
    assert.ok(archive.includes(`href="#assets/${s.league}/grades/${s.year}/${owner}/career/${n}"`));
  }
  nodes.search.value='Bryce Young';nodes.search.oninput();
  assert.match(nodes.results.innerHTML,/#assets\/dynasty\/grades\/2023\/jeremy\/career\/3/);
  assert.match(nodes.results.innerHTML,/#assets\/redraft\/grades\/2023\/joemass\/career\/177/);
  const pick=render('assets/dynasty/grades/2026/jeremy/career/13');
  assert.match(pick,/Denzel Boston/);
  assert.match(pick,/#verdicts\/dynasty\/all\/all\/1228025415973490688/);
  const deal=render('verdicts/dynasty/all/all/1228025415973490688');
  assert.match(deal,/#assets\/dynasty\/grades\/2026\/jeremy\/career\/13/);
  assert.match(deal,/Market then/);
  assert.match(deal,/Market now/);
  assert.match(deal,/Starter pts/);
  assert.match(render('verdicts/dynasty/all/all/big/then'),/aria-current="true">Market then/);
  assert.match(render('verdicts/dynasty/all/jeremy/flips/now'),/Show all deals/);
  assert.doesNotMatch(render('verdicts/redraft/all/all/big/now'),/Superflex|Market then|Stats Guy Fantasy/);
});

test('Insider routes keep trade links, owner scope and rumor labels separate',()=>{
  assert.match(render('home/redraft'),/#insider\/redraft/);
  render('verdicts/dynasty/all/jeremy');
  assert.match(nodes.sectionNav.innerHTML,/#insider\/dynasty\/feed\/jeremy/);
  for(const l of ['both','redraft','dynasty']){
    const page=render('insider/'+l);
    assert.match(page,/Trade wire/);
    assert.match(page,/Submit a tip/);
    assert.match(render('insider/'+l+'/ideas'),/Hypothetical swaps/);
    assert.match(render('insider/'+l+'/tracker'),/Rumor tracker/);
    assert.match(render('insider/'+l+'/rejected'),/Rejected Trade Hall of Shame/);
    const submit=render('insider/'+l+'/submit');
    assert.match(submit,/Post rumor/);
    assert.match(submit,/type="password"[^>]*required id="in-code"/);
    assert.match(submit,/goes public/);
    assert.doesNotMatch(submit,/Copy draft|Share privately|to Ben|in-draft/);
  }
  assert.doesNotMatch(render('insider/redraft/ideas/all'),/market value|Data from Stats Guy Fantasy/);
  assert.doesNotMatch(render('insider/dynasty/ideas/unknown/<unknown>'),/<unknown>/);
  const form=render('insider/redraft/submit/tom/rejected');
  assert.match(form,/value="tom" selected/);
  assert.match(form,/value="rejected" selected/);
  assert.doesNotMatch(form,/value="fuzzy"/);
});

test('Insider averages count each recorded week once, including zeroes and excluding missing data',()=>{
  const pid=Object.keys(data.boxes.players).find(k=>data.boxes.players[k][1]==='QB');
  const b={weeks:[{a:[[pid,10]],b:[[pid,10]]},{a:[[pid,0]]},{a:[[pid,null]]},{},null,{a:[[pid,50]]}]};
  const v=ctx.insiderPool(b,5).get(pid);
  assert.equal(v.weeks,2);
  assert.equal(v.rate,500);
  assert.equal(ctx.insiderLineup(['TE'],[v]),null);
  assert.equal(ctx.insiderGap('dynasty',{value:100},{value:80}),.2);
  assert.equal(ctx.insiderGap('dynasty',{value:100},{}),null);
  assert.equal(ctx.insiderGap('redraft',{rate:750},{rate:1000}),.25);
});

test('Insider shows the exact flex substitutions behind both gains and skips incomplete quotes',()=>{
  // The four changing starter averages on each side of the Week 14 Burrow/Lamb scenario.
  const base={league:'dynasty',year:data.current.seasons[0].year};
  const rosters={connor:['x','dak','caleb','bench1'],nihal:['y','love','milton','bench2']};
  const rates={x:21.66,dak:20.01,caleb:13.93,bench1:6.51,y:17.39,love:19.11,milton:7.33,bench2:6.93};
  const players=Object.fromEntries(Object.keys(rates).map(id=>[id,[id,['y','bench1','bench2'].includes(id)?'WR':'QB']]));
  const week=Object.fromEntries(Object.entries(rosters).map(([k,ids])=>[k,ids.map(id=>[id,rates[id]])]));
  const b={...base,slots:['QB','WR','SUPER_FLEX','K','DEF'],weeks:Array(4).fill(week)};
  const market={latest:{asOf:'2026-12-18',players:{x:['QB',1,1,6246],y:['WR',1,2,6269]}}};
  try{
    ctx.initialize({...data,market,boxes:{players,seasons:[b]},office:{seasons:[{...base,rosters,through:4,picks:[],rounds:0}]}});
    const rows=ctx.insiderIdeas('dynasty');
    assert.equal(rows.length,1);
    const [a,c]=rows[0].sides;
    assert.equal(a.gain,1393+1739-2166-651);
    assert.equal(c.gain,693+2166-733-1739);
    for(const side of [a,c]){
      assert.equal(side.revised.reduce((n,p)=>n+p.rate,0),side.before+side.gain);
      assert.ok(side.revised.includes(side.get)&&!side.revised.includes(side.send));
      assert.ok(!side.original.includes(side.get)&&side.original.includes(side.send));
    }
    const detail=render('insider/dynasty/ideas/connor/'+ctx.insiderIdeaKey(rows[0]));
    assert.match(detail,/In<\/b> · caleb, y/);
    assert.match(detail,/In<\/b> · bench2, x/);
    assert.match(detail,/Lineup comparison \(\+3\.15\)/);
    assert.match(detail,/Lineup comparison \(\+3\.87\)/);
    assert.doesNotMatch(render('insider/dynasty/ideas/jeremy'),/Open scenario/);
    b.weeks.pop();
    assert.equal(ctx.insiderIdeas('dynasty').length,0);
    b.weeks.push(week);
    delete market.latest.players.x;
    assert.equal(ctx.insiderIdeas('dynasty').length,0);
  }finally{ctx.initialize(data);}
});

test('Insider validates approved public fields and ties a closed tip to one matching deal',()=>{
  const check=(...insider)=>validateInsider({...data,community:{insider}});
  const done={key:'test-report',approved:true,kind:'tip',league:'dynasty',a:'jeremy',b:'nihal',
    headline:'Test headline',body:'Test copy',date:'2026-11-17',updated:'2026-11-18',status:'done',tradeId:'1428862674728390656'};
  check(done);
  for(const change of [{approved:false},{email:'private'},{b:'jeremy'},{a:'bennyg'},{league:'redraft'},
    {tradeId:'unknown'},{updated:'2026-11-17'},{date:'2026-11-19',updated:'2026-11-20'},
    {key:'all'},{status:'rumored'},{date:'2026-02-30'},{body:'123456789012345678'}]){
    assert.throws(()=>check({...done,...change}),/Insider entry/);
  }
  assert.throws(()=>check(done,{...done,key:'second-report'}),/completed trade/);
  assert.throws(()=>check(done,done),/duplicate/);
});

test('Insider renders reviewed tips safely and scores only resolved, attributed reports',()=>{
  const tip={approved:true,kind:'tip',league:'dynasty',a:'jeremy',b:'nihal',headline:'Test report',
    body:'<script>example</script>',date:'2026-11-17',updated:'2026-11-18',byline:'Test alias'};
  const insider=['rumored','confirmed','done','dead'].map(status=>({...tip,key:'test-'+status,status,
    ...(status==='done'?{tradeId:'1428862674728390656'}:{})}));
  const rejected={approved:true,kind:'rejected',key:'test-offer',league:'redraft',a:'tom',b:'jeremy',
    headline:'Test offer',body:'Test note',date:'2026-11-18',toA:'Example A',toB:'Example B'};
  insider.push(rejected);
  validateInsider({...data,community:{insider}});
  try{
    ctx.initialize({...data,community:{insider:[...insider,{...tip,approved:false,headline:'PRIVATE'}]}});
    const page=render('insider/both/tracker/all');
    assert.match(page,/&lt;script&gt;example/);
    assert.doesNotMatch(page,/PRIVATE|Test offer|<script>/);
    assert.match(page,/50\.0%/);
    assert.match(page,/#verdicts\/dynasty\/all\/all\/1428862674728390656/);
    assert.match(render('insider/both/tracker/jeremy/confirmed'),/A manager confirmed discussions/);
    assert.doesNotMatch(render('insider/both/tracker/jeremy/confirmed'),/See the completed deal/);
    assert.doesNotMatch(render('insider/dynasty/tracker/bennyg'),/Test report/);
    assert.doesNotMatch(render('insider/redraft/tracker/all'),/Test report/);
    assert.match(render('insider/redraft/rejected/tom/test-offer'),/Example A/);
    assert.doesNotMatch(render('insider/dynasty/rejected/jeremy'),/Example A/);
    assert.match(render('insider/redraft/submit/tom/rejected'),/Both managers agreed/);
    assert.match(render('insider/redraft/submit/tom/rejected'),/Post rejected offer/);
  }finally{ctx.initialize(data);}
});

test('section and local links preserve league, season, matchup and owner',()=>{
  for(const f of ['both','dynasty','redraft']){
    const page=render('compare/'+f);
    assert.ok(page.includes(`#compare/bennyg/noah/${f}/regular" aria-current="true"`));
    for(const year of [2023,2025,2026]){
      render(`analytics/${f}/luck/${year}/jeremy`);
      assert.ok(nodes.sectionNav.innerHTML.includes(`#lineups/${f}/${year}`));
      assert.ok(nodes.sectionNav.innerHTML.includes(`#charts/${f}/schedule/${year}/jeremy`));
    }
    render('offseason/'+f);
    assert.ok(nodes.sectionNav.innerHTML.includes('aria-current="page"'));
  }
  assert.match(render('museum/redraft/yearbook/2023'),/#history\/redraft\/2023/);
  assert.doesNotMatch(render('history/redraft/2023'),/2024 Redraft/);
  assert.match(render('history/redraft/2023'),/2023 Redraft/);
  assert.match(render('records/redraft'),/#box\/redraft\/2023\/3\/tom"><span>Tom 109.86 · Doorhy 109.84/);
  const box=render('box/redraft/2023/3/tom');
  assert.match(box,/109.86/);
  assert.match(box,/109.84/);
  render('players/dynasty/9228');
  assert.match(nodes.sectionNav.innerHTML,/#assets\/dynasty\/player\/Bryce%20Young/);
  render('assets/dynasty/player/Bryce%20Young');
  assert.match(nodes.sectionNav.innerHTML,/#players\/dynasty\/9228/);
});

test('archives search all rows, restore shared filters and limit initial output',()=>{
  const pickCount=()=>nodes.results.innerHTML.match(/Pick breakdown/g)?.length||0;
  render('draft/both');
  assert.equal(pickCount(),24);
  render('draft/both/all/all//48');
  assert.equal(pickCount(),48);
  const history=ctx.window.history;
  try{
    ctx.window.history={replaceState(a,b,url){ctx.location.hash=url;}};
    render('draft/dynasty');
    nodes.year.value='2023';
    nodes.filterOwner.value='jeremy';
    nodes.search.value='Bryce Young';
    nodes.search.oninput();
    assert.equal(ctx.location.hash,'#draft/dynasty/2023/jeremy/Bryce%20Young');
    const back=ctx.location.hash.slice(1),results=nodes.results.innerHTML;
    assert.equal(pickCount(),1);
    render('assets/dynasty/grades/2023/jeremy/career/3');
    assert.match(render(back),/value="Bryce Young"/);
    assert.equal(nodes.results.innerHTML,results);
    assert.doesNotMatch(render('draft/both/all/all/%22%3E%3Cimg%3E'),/<img>/);
    render('draft/both/all/all/%zz');
  }finally{ctx.window.history=history;}
  render('trades/both');
  assert.equal(nodes.results.innerHTML.match(/class="box trade"/g).length,12);
  const partner=ctx.networkState('both','all','all').links[0];
  const html=render('network/both/all/'+partner.key);
  assert.ok(html.includes('#trades/both/all/'+partner.key));
  assert.equal(html.match(/class="box trade"/g).length,Math.min(6,partner.items.length));
  render('trades/both/all/'+partner.key+'//1000');
  assert.equal(nodes.results.innerHTML.match(/class="box trade"/g).length,partner.items.length);
  for(const t of partner.items)assert.ok(nodes.results.innerHTML.includes('/tree/'+t.id));
});

test('two pick views and both trade trees use the same underlying assets',()=>{
  for(const path of ['offseason','office']){
    assert.match(render(path+'/dynasty/picks/2026/bennyg'),/4 in 2027 · 1 in 2028 · 5 total/);
  }
  assert.doesNotMatch(render('office/dynasty/needs/2026/connor'),/Contender|Outside top 6/);
  const id='1228025415973490688';
  assert.match(render('verdicts/dynasty/all/jeremy/'+id),/Points scored for the original recipients/);
  assert.ok(nodes.sectionNav.innerHTML.includes('#assets/dynasty/tree/'+id));
  render('assets/dynasty/tree/'+id);
  const returns='offseason/dynasty/trees/2026/all/'+id;
  assert.ok(nodes.sectionNav.innerHTML.includes('#'+returns));
  assert.ok(render(returns).includes(`value="${id}" selected`));
  assert.ok(nodes.sectionNav.innerHTML.includes('#assets/dynasty/tree/'+id));
  const grades=render('verdicts/both');
  assert.equal(grades.match(/class="box vr-deal"/g).length,12);
  assert.ok(!render('verdicts/both/all/all/big/points/12').includes(grades.match(/href="#verdicts\/both\/all\/all\/\d{12,}/)[0]));
});

test('a live rumor is unverified, escaped, scoped to the correct managers and superseded by editorial copy',()=>{
  const story={kind:'tip',key:'wire-11111111-1111-4111-8111-111111111111',status:'rumored',league:'dynasty',
    a:'jeremy',b:'bennyg',headline:'<b>A WR?</b>',body:'Testing the wire',date:'2026-12-22',posted:'2026-12-22T12:00:00.000Z'};
  const r=ctx.wireReport({...story,approved:true,code:'INTERNAL',tradeId:'not-public'});
  assert.ok(r);assert.equal(r.status,'rumored');
  assert.doesNotMatch(JSON.stringify(r),/approved|INTERNAL|not-public/);
  for(const bad of [{b:'jeremy'},{b:'tom'},{status:'done'},{status:'confirmed'},{key:'<bad>'},{date:'2026-12-23'},{kind:'rejected'},{posted:'bad'}])
    assert.equal(ctx.wireReport({...story,...bad}),null);
  ctx.reportForTest=r;
  vm.runInContext('wireReports=[reportForTest]',ctx);
  try{
    const html=render('insider/both/tracker/jeremy/rumored');
    assert.match(html,/&lt;b&gt;A WR/);assert.match(html,/Submitted by Anonymous/);assert.match(html,/Unverified tip/);
    assert.doesNotMatch(html,/<b>A WR|Insider track records/);
    assert.match(render('home/dynasty'),/A WR\?/);
    assert.match(render('insider/dynasty/tracker/all/'+r.key),/Testing the wire/);
    assert.doesNotMatch(render('insider/redraft/tracker'),/Testing the wire/);
    assert.doesNotMatch(render('insider/both/tracker/noah'),/Testing the wire/);
    const edited={...r,approved:true,status:'dead'};
    const merged=ctx.wireMerge([edited],[r,r]);
    assert.equal(merged.length,1);assert.equal(merged[0].status,'dead');
  }finally{vm.runInContext('wireReports=[]',ctx);delete ctx.reportForTest;}
});

test('the posting client uses the tip endpoint and requires an actual matching receipt',async()=>{
  const fake={kind:'tip',league:'redraft',a:'tom',b:'jeremy',headline:'Test',body:'Another test',permission:true,code:'private'};
  const tip={...fake,status:'rumored',key:'wire-11111111-1111-4111-8111-111111111111',date:'2026-12-22',posted:'2026-12-22T05:00:00.000Z'};
  const calls=[];
  ctx.AbortSignal=AbortSignal;
  ctx.fetch=async(url,request)=>{
    calls.push([url,request]);
    return {ok:true,json:async()=>({tip,duplicate:true})};
  };
  try{
    const result=await ctx.postInsiderTip(fake);
    assert(result.duplicate);
    assert.equal(result.tip.code,undefined);
    const [[url,request]]=calls;
    assert.equal(url,'https://jetlag-insider.bengriffith.chatgpt.site/tips');
    assert.equal(request.method,'POST');assert.equal(request.credentials,'omit');
    assert.equal(request.redirect,'error');assert.deepEqual(JSON.parse(request.body),fake);
    ctx.fetch=async()=>({ok:true,json:async()=>({tip:{...tip,status:'done'}})});
    await assert.rejects(()=>ctx.postInsiderTip(fake),/Unexpected response/);
    ctx.fetch=async()=>({ok:false,status:401,json:async()=>({error:'Wrong code'})});
    await assert.rejects(()=>ctx.postInsiderTip(fake),e=>e.reason==='Wrong code');
  }finally{delete ctx.AbortSignal;delete ctx.fetch;vm.runInContext('wireReports=[]',ctx);}
});
