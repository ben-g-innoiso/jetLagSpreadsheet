import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['current','archive','leagueHistory','teams','postseason','community']
  .map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const snapshot=()=>structuredClone(data);
function client(data,globals={}){
  const ctx=vm.createContext({community:data.community,...globals});
  for(const key of ['analytics','club','app'])vm.runInContext(read('src/'+key+'.js').split('\nboot().catch')[0],ctx);
  ctx.initialize(data);
  return ctx;
}
const stamp='2026-12-16T05:00:00Z';

test('Week 15 publication used only regular season data, including corrected matchups',()=>{
  const ctx=client(data);
  const locked=data.community.picks.filter(p=>p.year===2026&&p.week===15);
  assert.equal(locked.length,8);
  for(const p of locked){
    assert.equal(p.through,14);
    assert.ok(Number.isFinite(Date.parse(p.lockedAt)));
    assert.notEqual(p.powerA,p.powerB);
    assert.equal(p.model,p.powerA>p.powerB?p.a:p.b);
  }
  assert.ok(locked.some(p=>p.league==='dynasty'&&p.a==='chris'&&p.b==='gil'));
  const regular=ctx.clubGames('both',2025,14);
  assert.ok(regular.every(g=>g.model===null&&g.final));
});

test('regular season predictions cannot use future results or current standings',()=>{
  const ctx=client(data);
  for(const s of data.archive.filter(s=>s.year===2025)){
    const partial={...s,through:6,games:s.games.filter(g=>g[0]<=6),
      schedule:s.games.filter(g=>g[0]===7).map(g=>g.slice(0,3))};
    const picks=ctx.clubFreeze(partial,null,stamp);
    const later={...partial,games:s.games,standings:[]};
    assert.ok(picks.length>0);
    assert.deepEqual(ctx.clubFreeze(later,null,stamp),picks);
    for(const p of picks)assert.equal(p.through,6);
  }
});

test('freeze is append-only, skips finals and never invents a pick for an unknown opponent',()=>{
  const ctx=client(data);
  const s={year:2030,league:'dynasty',through:1,games:[[1,'a','b',7,5]],schedule:[[2,'a','b'],[3,'a','b']]};
  const initial=ctx.clubFreeze(s,null,stamp);
  assert.equal(initial.length,1);
  assert.equal(initial[0].week,2);
  assert.equal(initial[0].model,'a');
  s.schedule=[[2,'b','a']];
  assert.equal(ctx.clubFreeze(s,null,stamp,initial).length,0);
  s.schedule=[];
  const bracket={winners:[{a:'a',b:'b',x:0,y:1,winner:'b',week:2},{a:null,b:'b',week:3}]};
  assert.equal(ctx.clubFreeze(s,bracket,stamp).length,0);
  assert.equal(ctx.clubFreeze({...s,through:0},null,stamp).length,0);
  assert.equal(ctx.clubFreeze({...s,games:[[1,'a','b',1,1]],schedule:[[2,'a','b']]},null,stamp).length,0);
});

test('guest, model and local picks use high scorer even when the lower score advances',()=>{
  const d=snapshot();
  const s=d.postseason.seasons.find(s=>s.year===2026&&s.league==='dynasty');
  const g=s.losers[0];
  Object.assign(g,{a:'connor',b:'jaylos',x:100,y:130,winner:'connor'});
  const row={year:2026,league:'dynasty',week:15,lockedAt:stamp};
  d.community.guests=[{...row,name:'<guest>',picks:[['jaylos','connor','jaylos']]}];
  d.community.picks=[{...row,a:'connor',b:'jaylos',through:14,model:'connor'}];
  const ctx=client(d);
  const rows=ctx.clubGames('dynasty',2026,15);
  const game=rows.find(g=>g.a==='connor');
  assert.equal(game.winner,'jaylos');
  assert.equal(game.guest,'jaylos');
  assert.equal(game.model,'connor');
  assert.equal(ctx.clubSave(game.key,'connor'),false);
  assert.equal(ctx.clubScore(rows,ctx.clubMine).right,0);
  assert.equal(ctx.clubScore(rows,g=>g.guest).right,1);
  const html=ctx.clubView('dynasty','picks','2026','15');
  assert.match(html,/&lt;guest&gt;/);
  assert.match(html,/1 shared game/);
  assert.doesNotMatch(html,/<guest>/);
  g.y=g.x;
  ctx.initialize(d);
  const result=ctx.clubScore(ctx.clubGames('dynasty',2026,15),g=>g.guest);
  assert.equal(result.ties,1);
  assert.equal(result.total,0);
  g.b='david';
  ctx.initialize(d);
  const changed=ctx.clubGames('dynasty',2026,15).find(g=>g.a==='connor');
  assert.ok(!changed.model&&!changed.guest&&!ctx.clubMine(changed));
});

test('belt is seeded by actual prior champion and survival drops only the lowest active score',()=>{
  const d=snapshot();
  const ctx=client(d);
  for(const [l,first,last,alive] of [['dynasty','noah','chris','david'],['redraft','jaylos','jaylos','joemass']]){
    const s=[...d.current.seasons,...d.archive].find(s=>s.year===2026&&s.league===l);
    const belt=ctx.clubBelt(l,2026);
    assert.equal(belt.length,14);
    assert.equal(belt[0].holder,first);
    assert.equal(belt.at(-1).winner,last);
    assert.equal(ctx.clubSurvival(s).alive.join(),alive);
    for(let i=1;i<belt.length;i++)assert.equal(belt[i].holder,belt[i-1].winner);
    const opener=s.games.find(([w,a,b])=>w===1&&[a,b].includes(first));
    opener[4]=opener[3];
    ctx.initialize(d);
    assert.equal(ctx.clubBelt(l,2026)[0].winner,first);
  }
  const contest=ctx.clubSurvival({through:2,games:[[1,'a','b',7,7],[2,'b','a',8,9]]});
  assert.equal(contest.rounds[0].left,2);
  assert.equal(contest.alive.join(),'a');
});

test('only reviewed ballots count, local votes persist and export by league',()=>{
  const d=snapshot();
  const row={year:2026,league:'dynasty',name:'Guest',votes:{mvp:'noah'}};
  d.community.ballots=[row,{...row,name:' guest '},{...row,name:'other',votes:{gm:'unknown'}}];
  const memory=new Map();
  const localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
  const ctx=client(d,{localStorage});
  const state=ctx.clubState('both','awards',2026);
  const s=state.seasons.find(s=>s.league==='dynasty');
  const key=ctx.clubVoteKey(s,'mvp');
  assert.equal(ctx.clubSave(key,'gil'),true);
  assert.equal(client(d,{localStorage}).clubRead(key),'gil');
  assert.equal(ctx.clubBallots(s,ctx.clubRoster(s)).length,1);
  const exports=ctx.clubEntries(state,'Voter');
  assert.equal(exports.length,1);
  assert.equal(exports[0].votes.mvp,'gil');
  assert.match(ctx.clubText(exports),/Gil/);
  assert.match(ctx.clubView('dynasty','awards',2026),/Noah 1/);
  assert.equal(ctx.clubSave(key,''),true);
  assert.equal(memory.size,0);
});

test('selection, copy and clearing work without clipboard access or storage',async()=>{
  const root={querySelectorAll:()=>[],querySelector:()=>null};
  const nodes={club:root,'club-share':{},'club-nickname':{value:'Guest'},'club-status':{},'club-progress':{},'club-fallback':{select(){}}};
  const d=snapshot();
  const p=d.postseason.seasons.find(s=>s.year===2026&&s.league==='dynasty');
  Object.assign(p.winners[0],{a:'jeremy',b:'joemass',winner:null,x:null,y:null});
  const ctx=client(d,{document:{getElementById:id=>nodes[id]}});
  const g=ctx.clubGames('dynasty',2026,15)[0];
  ctx.bindClub('dynasty','picks','2026','15');
  const click=dataset=>root.onclick({target:{closest:()=>({dataset})}});
  await click({clubKey:g.key,clubId:g.a});
  assert.equal(ctx.clubMine(g),g.a);
  await click({clubCopy:'text'});
  assert.match(nodes['club-fallback'].value,/Jeremy over Joemass/);
  await click({clubCopy:'json'});
  const entry=JSON.parse(nodes['club-fallback'].value)[0];
  assert.deepEqual(entry.picks,[[g.a,g.b,g.a]]);
  await click({clubCopy:'reset'});
  assert.equal(ctx.clubMine(g),null);
});

test('all deep links render safely without community or bracket data',()=>{
  const ctx=client({...data,community:undefined,postseason:undefined});
  for(const mode of ['picks','belt','survival','awards','<script>']){
    for(const f of ['both','dynasty','redraft','<script>']){
      const html=ctx.clubView(f,mode,'bad','<script>');
      assert.equal((html.match(/<h1>/g)||[]).length,1);
      assert.doesNotMatch(html,/undefined|NaN|Infinity|<script>/);
    }
  }
});
