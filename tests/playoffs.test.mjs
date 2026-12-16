import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=file=>readFileSync(file,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','current','archive','postseason'].map(k=>[k,JSON.parse(read(`data/${k}.json`))]));
const nodes={'po-year':{},'po-redraft':{querySelector:()=>null}};
const ctx=vm.createContext({data,postseason:data.postseason,location:{},document:{getElementById:id=>nodes[id]}});
const app=read('src/app.js').split('async function boot(')[0];
vm.runInContext(read('src/playoffs.js')+'\n'+app+'\ninitialize(data);',ctx);

test('every available bracket and final standings page renders, including pre-Sleeper seasons',()=>{
  for(const s of data.leagueHistory){
    for(const sub of ['championship','consolation']){
      const view=ctx.playoffView(s.league,s.year,sub);
      assert.match(view,/Playoff Central/);
      assert.doesNotMatch(view,/undefined|NaN|Infinity|null/);
      assert.ok(view.includes(s.year+' · '));
    }
  }
  assert.match(ctx.playoffView('redraft',2015),/Kirk Cousins/);
  assert.match(ctx.playoffView('redraft',2015),/Round-by-round results are unavailable/);
  assert.doesNotMatch(ctx.playoffView('redraft',2015),/data-pick/);
  const past=ctx.playoffView('redraft',2025);
  assert.match(past,/Champion · Jaylos/);
  assert.match(past,/155\.14/);
  assert.match(past,/#compare\/bennyg\/jaylos\/redraft/);
  assert.match(ctx.playoffView('both',2025,'consolation'),/lower score advances/);
});

test('recorded W–L and upsets exclude unplayed and consolation games',()=>{
  const actual=ctx.playoffGames();
  const winners=data.postseason.seasons.flatMap(s=>s.winners.filter(g=>g.winner&&Number.isFinite(g.x)&&Number.isFinite(g.y)));
  assert.equal(actual.length,winners.length);
  assert.ok(actual.length>=49);
  for(const game of actual){
    const season=data.postseason.seasons.find(s=>s.year===game.year&&s.league===game.league);
    assert.ok(season.winners.some(g=>g.match===game.match&&g.winner===game.winner));
    assert.ok(game.a!==game.b&&[game.a,game.b].includes(game.winner));
  }
  for(const f of ['both','dynasty','redraft']){
    const rows=ctx.poCareers(f);
    const career=data.leagueHistory.filter(s=>s.results.length&&(f==='both'||s.league===f));
    assert.equal(rows.reduce((sum,r)=>sum+r.titles,0),career.length);
    assert.equal(rows.reduce((sum,r)=>sum+r.finals,0),2*career.length);
    assert.equal(rows.reduce((sum,r)=>sum+r.playoffs,0),6*career.length);
    assert.equal(rows.reduce((sum,r)=>sum+r.w-r.l,0),0);
    const surprises=ctx.poUpsets(f);
    assert.ok(surprises.length>0);
    assert.ok(surprises.every((r,i)=>r.low>r.top&&(!i||r.gap<=surprises[i-1].gap)));
  }
});

test('bracket picks propagate to later rounds and invalidate changed matchups without changing the source',()=>{
  const game=(match,round,rest)=>({match,round,...rest});
  const fixture=[game(1,1,{a:'chris',b:'gil',originalA:'connor'}),game(2,1,{a:'noah',b:'david'}),
    game(3,2,{fromA:'W1',fromB:'W2',place:1}),game(4,2,{fromA:'L1',fromB:'L2',place:3})];
  const saved=JSON.stringify(fixture);
  const picks=new Map([[1,{a:'chris',b:'gil',winner:'chris'}],[2,{a:'noah',b:'david',winner:'david'}],
    [3,{a:'chris',b:'david',winner:'david'}]]);
  let result=ctx.poResolve(fixture,picks);
  assert.equal(result[2].decided,'david');
  assert.equal(result[3].a,'gil');
  assert.equal(result[3].b,'noah');
  picks.get(1).winner='gil';
  result=ctx.poResolve(fixture,picks);
  assert.equal(result[2].a,'gil');
  assert.ok(!result[2].decided);
  assert.ok(!picks.has(3));
  assert.equal(JSON.stringify(fixture),saved);
});

test('2026 matchups preserve Sleeper overrides and the year selector preserves bracket and league',()=>{
  const main=ctx.playoffView('both',2026);
  assert.match(main,/Jeremy.*25\.18 points ahead of Benny G/);
  assert.match(main,/Chris.*17\.74 points ahead of Noah/);
  assert.doesNotMatch(main,/Sleeper lists/);
  assert.match(main,/#9[\s\S]+Chris/);
  assert.match(main,/#10[\s\S]+Jeremy/);
  ctx.bindPlayoffs('redraft',2026,'consolation');
  nodes['po-year'].value='2023';
  nodes['po-year'].onchange();
  assert.equal(ctx.location.hash,'playoffs/redraft/2023/consolation');
});

test('interactive picks progress from both openers to a champion, then reset cleanly',()=>{
  const slot=nodes['po-redraft'];
  const game=(match,round,rest)=>({match,round,...rest});
  const original=data.postseason.seasons;
  const official=original.find(s=>s.league==='redraft'&&s.year===2026);
  const winners=[
    game(1,1,{a:'noah',b:'gil'}),game(2,1,{a:'chris',b:'jaylos'}),
    game(3,2,{fromA:'W1',fromB:'W2',place:1})
  ];
  data.postseason.seasons=[{...official,winners}];
  try{
    ctx.bindPlayoffs('redraft',2026,'championship');
    const click=(game,pick)=>slot.onclick({target:{closest:()=>({
      dataset:{game,pick},hasAttribute:key=>!game&&key==='data-clear'
    })}});
    click(1,'noah');
    click(2,'jaylos');
    assert.match(slot.innerHTML,/data-game="3" data-pick="jaylos"/);
    click(3,'jaylos');
    assert.match(slot.innerHTML,/Champion pick · Jaylos/);
    click(1,'gil');
    assert.doesNotMatch(slot.innerHTML,/Champion pick/);
    click();
    assert.doesNotMatch(slot.innerHTML,/Reset picks|aria-pressed="true"/);
    assert.equal(ctx.playoffGames().length,0);
  }finally{
    data.postseason.seasons=original;
  }
});

test('the points explanation needs a confirmed qualifier and handles ties',()=>{
  const s=data.postseason.seasons.find(s=>s.year===2026&&s.league==='dynasty');
  assert.equal(ctx.poBerth({...s,winners:[]}),null);
  const rows=data.current.seasons.find(t=>t.league==='dynasty').standings;
  const chris=rows.find(r=>r.id==='chris'),noah=rows.find(r=>r.id==='noah');
  const before=chris.pf;
  try{
    chris.pf=noah.pf;
    assert.match(ctx.poBerth(s).text,/tied.*Noah/i);
    chris.pf-=1;
    assert.equal(ctx.poBerth(s),null);
    assert.match(ctx.playoffView('dynasty',2026),/Sleeper lists Chris in place of Connor/);
  }finally{chris.pf=before;}
});
