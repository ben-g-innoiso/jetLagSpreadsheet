import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','current','archive','lineups','postseason','boxes','office','community','editions'].map(k=>[k,JSON.parse(read(`data/${k}.json`))]));
const node=()=>({value:'',focus(){},classList:{toggle(){}},setAttribute(){},getAttribute(){return 'false'}});
const ids=['content','menu','nav','freshness','year','first','second','results','filterOwner','search','snapshot'];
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
test('weekly results link to the correct rivalry in the selected league',()=>{
  for(const s of data.current.seasons){
    const other=s.league==='dynasty'?'redraft':'dynasty';
    for(let w=1;w<=s.through;w++){
      const html=render(`home/${s.league}/${w}`);
      assert.ok(html.includes(`id="rank-${s.league}"`));
      assert.ok(!html.includes(`id="rank-${other}"`));
      const cards=html.match(/<a href="#compare\/[^"]+" title="Compare [^"]+">.*?<\/a>/g)??[];
      assert.equal(cards.length,6);
      for(const [,a,b,x,y] of s.games.filter(g=>g[0]===w)){
        const card=cards.find(c=>c.includes(`#compare/${a}/${b}/${s.league}"`));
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
