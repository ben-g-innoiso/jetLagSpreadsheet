import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','archive','current','postseason','boxes','lineups','community'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const nodes={};
const ctx=vm.createContext({document:{getElementById:k=>nodes[k]},location:{}});
for(const k of ['recaps','analytics','club','museum','weekly','match','app']){
  vm.runInContext(read('src/'+k+'.js').split('async function boot(')[0],ctx);
}
ctx.initialize(data);

test('pregame comparison reproduces the Dynasty opener, both perspectives and saved calls',()=>{
  const args=['dynasty',2026,15,'jeremy'];
  const {s,g}=ctx.matchState(...args);
  const html=ctx.matchView(...args);
  for(const text of ['9–5','8–6','125.78','125.51','92–62','94–60','484.44','481.96','86.2%','87.2%',
    '#6</strong><span>Power rank</span><strong>#5','2–5','Separated by 0.27','Model pick &nbsp;<b>Joemass','6–8','Save PNG']){
    assert.ok(html.includes(text),text);
  }
  const model=ctx.matchSeason(s,g);
  const power=model.axes.find(t=>t.short==='Power');
  assert.ok(power.scores[1].fraction>power.scores[0].fraction);
  assert.equal(ctx.matchPercentile(3,[1,2,3]),1);
  assert.equal(ctx.matchPercentile(2,[2,2,2,2]),.5);
  assert.equal(ctx.matchPercentile(1,[1,2,3]),0);
  const log=ctx.matchHistory(g);
  assert.equal(log.regular.length,7);
  assert.ok(log.post.some(t=>t.year===2025&&t.week===17&&t.x===121.06&&t.y===110.30));
  assert.match(ctx.matchView('dynasty',2026,15,'joemass'),/Joemass went <b>5–2/);
  assert.equal(ctx.matchState('dynasty',2026,15,'chris').g.b,'gil');
  assert.equal(ctx.matchState('dynasty',2026,15,'connor').g.side,'consolation');
});
test('every archived or confirmed matchup is selectable and never includes itself in prior games',()=>{
  for(const s of vm.runInContext('snapshots',ctx)){
    for(const t of ctx.clubGames(s.league,s.year)){
      const {g}=ctx.matchState(t.league,String(t.year),String(t.week),t.b);
      assert.equal(g.a,t.b);
      assert.equal(g.b,t.a);
      assert.equal(g.week,t.week);
      assert.equal(g.side,t.side);
      assert.equal(g.x,undefined);
      assert.equal(g.winner,undefined);
      for(const r of ctx.matchHistory(g).log){
        assert.equal(r.league,t.league);
        assert.ok(r.year<t.year||r.year===t.year&&r.week<t.week);
        assert.equal(r.a,g.a);
        assert.equal(r.b,g.b);
      }
    }
  }
});
test('week cutoff holds for scores, series, lineup data, positions and poster',()=>{
  const args=['redraft',2024,4,'david'];
  const {s,g}=ctx.matchState(...args);
  const model=ctx.matchSeason(s,g);
  assert.equal(model.left.scores[2].score,112);
  assert.equal(model.weeks.length,3);
  const [prior]=ctx.matchPrior(s,g);
  assert.equal(prior.starts,3);
  assert.equal(prior.log[2].x,112);
  assert.ok(prior.positions.has('DEF'));
  const box=data.boxes.seasons.find(t=>t.year===2024&&t.league==='redraft');
  const raw=box.weeks.slice(0,3).flatMap(t=>t.david.slice(0,box.slots.length));
  const wr=raw.filter(([id])=>data.boxes.players[id]?.[1]==='WR');
  assert.equal(prior.positions.get('WR'),wr.reduce((n,[,pts])=>n+Math.round(pts*100),0));
  assert.equal([...prior.positions.values()].reduce((a,b)=>a+b),raw.reduce((n,[,pts])=>n+Math.round(pts*100),0));
  const pregame=()=>ctx.matchView(...args).replace(/<details class="match-final box">[\s\S]*?<\/details>/,'');
  const before=pregame();
  const changed=structuredClone(data);
  const same=t=>t.league===g.league&&t.year===g.year;
  const selected=changed.archive.find(same).games.find(t=>t[0]===g.week&&t.includes('david'));
  selected[selected.indexOf('david')+2]=750;
  changed.boxes.seasons.find(same).weeks[g.week-1].david[0][1]=920;
  changed.lineups.seasons.find(same).owners.david[g.week-1][1]=915;
  ctx.initialize(changed);
  try{
    assert.match(ctx.matchView(...args),/750\.00/);
    assert.equal(pregame(),before);
  }finally{ctx.initialize(data);}
  const opening=ctx.matchView('dynasty',2022,1);
  assert.doesNotMatch(opening,/Stat radar|Weeks 1–0|NaN|undefined/);
  assert.match(opening,/WEEK 1 · REGULAR SEASON/);
});
test('official bracket outcomes stay separate from higher-score picks and prior form includes postseason games',()=>{
  const last=ctx.matchView('dynasty',2025,17,'nihal');
  assert.match(last,/Benny G 28\.20 · Nihal 87\.70/);
  assert.match(last,/Benny G finishes last/);
  assert.match(last,/WEEK 17 · LAST-PLACE GAME/);
  assert.match(last,/Picks are for the higher score/);
  assert.match(last,/#box\/dynasty\/2025\/16\/nihal/);
  assert.match(last,/85\.92/);
  assert.match(ctx.matchView('dynasty',2025,17,'jaylos'),/Noah wins the title/);
  const {s,g}=ctx.matchState('dynasty',2025,16,'jeremy');
  assert.equal(ctx.matchPrior(s,g)[0].starts,14);
  assert.equal(ctx.matchPrior(s,g)[1].starts,15);
  assert.match(ctx.matchView('dynasty',2025,16,'jeremy'),/No game/);
});
test('hostile hashes and guest names are safe, unavailable lineups and byes remain clear',()=>{
  const hostile='"><script>bad()</script>';
  for(const input of ['__proto__','constructor',hostile,undefined]){
    const html=ctx.matchView(input,input,input,input);
    assert.doesNotMatch(html,/NaN|undefined|Infinity|<script>|__proto__/);
    assert.equal(html.match(/<h1>/g).length,1);
    ctx.bindMatch(input,input,input,input);
  }
  assert.match(ctx.matchView('dynasty',2026,15,'david'),/No confirmed game for David/);
  const card={league:'dynasty',year:2026,week:15,name:hostile,lockedAt:'2026-12-15',picks:[['jeremy','joemass','jeremy']]};
  ctx.initialize({...data,boxes:null,lineups:null,community:{guests:[card]}});
  try{
    const html=ctx.matchView('dynasty',2026,15,'jeremy');
    assert.match(html,/&lt;script&gt;bad/);
    assert.match(html,/Lineup efficiency is unavailable/);
    assert.match(html,/Starter positions are unavailable/);
    assert.doesNotMatch(html,/NaN|undefined|Infinity|<script>/);
  }finally{ctx.initialize(data);}
});
test('chart changes update the selected metric and week controls follow the selected owner',()=>{
  const buttons=['score','power','rank'].map(matchMode=>({dataset:{matchMode},setAttribute(k,v){this[k]=v;}}));
  nodes['match-modes']={querySelectorAll:()=>buttons};
  nodes['match-chart']={};
  for(const [k,value] of Object.entries({league:'dynasty',year:'2026',week:'15',game:'jeremy'}))nodes['match-'+k]={value};
  ctx.bindMatch('dynasty','2026','15','jeremy');
  for(const [i,label] of ['Weekly points','Power rank','Standings'].entries()){
    buttons[i].onclick();
    assert.ok(nodes['match-chart'].innerHTML.includes(label+' through Week 14'));
    assert.equal(buttons.filter(b=>b['aria-pressed']==='true').length,1);
  }
  nodes['match-week'].value='5';
  nodes['match-week'].onchange();
  assert.equal(ctx.location.hash,'match/dynasty/2026/5/jeremy');
});
