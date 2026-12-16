import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=f=>readFileSync(f,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','current','archive','postseason'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const nodes={};
const ctx=vm.createContext({data,location:{},document:{getElementById:id=>nodes[id]}});
vm.runInContext(read('src/race.js')+'\n'+read('src/app.js').split('async function boot(')[0]+'\ninitialize(data);',ctx);
const model=(c,n=300)=>ctx.raceModel(c,new Map(),false,n);
const sum=(m,key)=>m.teams.reduce((n,t)=>n+t[key],0);
const ids=(c,list)=>Array.from(list,i=>c.ids[i]).sort();

test('all nine regular seasons replay to the actual six entrants and both bye teams',()=>{
  let checked=0;
  for(const s of data.postseason.seasons){
    const c=ctx.raceConfig(s.league,s.year,14);
    if(!c)continue;
    const m=model(c);
    const expected=s.winners.filter(g=>g.round===1).flatMap(g=>[g.a,g.b]);
    const byes=s.winners.filter(g=>g.round===2&&!g.place).map(g=>g.fromA?g.b:g.a).sort();
    assert.deepEqual(ids(c,m.projected),expected.concat(byes).sort());
    assert.deepEqual(ids(c,m.projected.slice(0,2)),byes);
    assert.deepEqual(ids(c,m.official.byes),byes);
    assert.ok(m.official.matches.every(g=>g.winner===-1));
    assert.equal(sum(m,'w')+sum(m,'t')/2,84);
    assert.equal(sum(m,'play'),6*m.draws);
    for(const t of m.teams)assert.equal(t.play,m.field.includes(t.i)?m.draws:0);
    checked++;
  }
  assert.ok(checked>=9);
});

test('cutoffs prevent any later scores, participants or winners from affecting a replay',()=>{
  const c=ctx.raceConfig('redraft',2025,8,'jaylos');
  const view=ctx.raceView('redraft',2025,8,'jaylos');
  const bracket=c.bracket.map(g=>({...g}));
  const scores=c.s.games;
  try{
    c.s.games=scores.map(g=>g[0]<=8?g:[...g.slice(0,3),999.99,999.99]);
    c.bracket.forEach(g=>{g.x=777.77;g.y=999.99;g.winner=g.a;});
    assert.equal(ctx.raceView('redraft',2025,8,'jaylos'),view);
  }finally{
    c.s.games=scores;
    c.bracket.forEach((g,i)=>Object.assign(g,bracket[i]));
  }
  for(const w of [14,15,16,17]){
    const m=model(ctx.raceConfig('redraft',2025,w));
    assert.equal(m.titlePath.filter(g=>g.winner>=0).length,[0,2,4,5][w-14]);
    for(const g of m.titlePath){
      if(g.week>w)assert.equal(g.score,null);
      if(g.week>w+1)assert.ok(g.a<0||g.b<0);
      if(g.winner>=0)assert.equal(m.teams[g.a===g.winner?g.b:g.a].title,0);
    }
    if(w===17)assert.equal(m.teams.find(t=>t.id==='jaylos').title,m.draws);
  }
});
test('seeded results conserve playoff, title and bye slots and bound the modeled outcomes',()=>{
  const c=ctx.raceConfig('dynasty',2026,12,'connor');
  const m=model(c,1000);
  assert.deepEqual(m,model(c,1000));
  for(const [key,n] of [['play',6],['points',1],['bye',2],['title',1]])assert.equal(sum(m,key),n*m.draws);
  for(const t of m.teams){
    assert.equal(t.open.length,2);
    assert.ok(t.bye<=t.play&&t.title<=t.play);
    assert.ok(t.sos>0);
    if(t.best>5)assert.equal(t.play,t.points);
    if(t.worst<=2)assert.equal(t.bye,m.draws);
  }
  assert.ok(m.swings.length);
  assert.ok(m.swings.every((g,i)=>g.week>12&&g.win>=g.loss&&(!i||g.swing<=m.swings[i-1].swing)));
  const tied=new Map(c.games.filter(g=>g.week>12).map(g=>[g.key,[10000,10000]]));
  const scenario=ctx.raceModel(c,tied,false,100);
  assert.ok(!scenario.open&&!scenario.official&&scenario.teams.every(t=>t.t>=2));
});
test('future schedule alone suffices and an incomplete one cannot invent matchups',()=>{
  const c=ctx.raceConfig('dynasty',2026,10);
  const s=c.s,copy={...s};
  try{
    s.schedule=s.games.filter(g=>g[0]>10).map(g=>g.slice(0,3));
    s.games=s.games.filter(g=>g[0]<=10);
    s.through=10;
    const early=ctx.raceConfig('dynasty',2026,10);
    assert.deepEqual(c.games,early.games);
    s.schedule.pop();
    assert.match(ctx.raceView('dynasty',2026,10),/complete 14-week schedule/);
  }finally{delete s.schedule;Object.assign(s,copy);}
});
test('straight standings and score overrides start isolated scenarios, then reset',()=>{
  const view=ctx.raceView('dynasty',2026,14,'chris');
  assert.match(view,/Chris takes the place of Connor/);
  assert.match(ctx.raceView('redraft',2026,14),/Jeremy takes the place of Benny G/);
  assert.doesNotMatch(ctx.raceView('bad',42,'x','<evil>'),/NaN|undefined|Infinity|<evil>/);
  const original=JSON.stringify(data);
  const c=ctx.raceConfig('dynasty',2026,14,'chris');
  const m=ctx.raceModel(c,new Map(),true,100);
  assert.equal(m.team.play,0);
  assert.equal(m.teams.find(t=>t.id==='connor').play,m.draws);
  for(const id of ['edit','edit-week','owner','year','week','jump','reset','rule','feedback','grid','output'])nodes['race-'+id]={};
  for(const g of c.games.filter(g=>g.week===14))for(const j of [0,1])nodes['race-score-'+g.key+'-'+j]={value:String(g.score[j]/100)};
  ctx.bindRace('dynasty',2026,14,'chris');
  const submit=()=>nodes['race-edit'].onsubmit({preventDefault(){}});
  const target=c.games.find(g=>g.week===14);
  nodes['race-score-'+target.key+'-0'].value='250.33';
  submit();
  assert.match(nodes['race-output'].innerHTML,/1 game changed/);
  nodes['race-rule'].value='six';
  submit();
  assert.match(nodes['race-output'].innerHTML,/Straight top six/);
  nodes['race-reset'].onclick();
  assert.match(nodes['race-output'].innerHTML,/Chris takes the place of Connor/);
  assert.equal(JSON.stringify(data),original);
});

test('every regular season cutoff uses six actual pairings a week and only known scores',()=>{
  for(const s of [...data.archive,...data.current.seasons]){
    if(s.through<14)continue;
    for(let w=1;w<=14;w++){
      const c=ctx.raceConfig(s.league,s.year,w);
      const m=model(c,20);
      assert.equal(c.games.length,84);
      assert.equal(c.games.filter(g=>g.score).length,6*w);
      assert.ok(c.games.every(g=>g.week<=w||!g.score));
      for(const t of m.teams){
        assert.equal(t.w+t.t+t.l,w);
        assert.equal(t.open.length,14-w);
        assert.ok(t.best<=t.rank&&t.worst>=t.rank);
        const opp=c.games.filter(g=>g.week>w&&[g.a,g.b].includes(t.i)).map(g=>g.a===t.i?g.b:g.a);
        assert.deepEqual(t.open,opp);
        if(w<14){
          const total=opp.reduce((n,i)=>n+m.teams[i].pf,0);
          assert.ok(Math.abs(t.sos-total/100/w/(14-w))<1e-6);
        }
      }
    }
  }
});
test('scenario input requires pairs and keeps a future score private to its replay',()=>{
  const c=ctx.raceConfig('redraft',2026,13,'jaylos');
  const g=c.games.find(g=>g.week===14);
  const initial=JSON.stringify(data);
  for(const key of ['edit','edit-week','owner','year','week','jump','reset','rule','feedback','grid','output'])nodes['race-'+key]={};
  for(const game of c.games.filter(g=>g.week===14))for(const j of [0,1])nodes['race-score-'+game.key+'-'+j]={value:''};
  ctx.bindRace('redraft',2026,13,'jaylos');
  const submit=()=>nodes['race-edit'].onsubmit({preventDefault(){}});
  nodes['race-score-'+g.key+'-0'].value='0';
  submit();
  assert.match(nodes['race-feedback'].textContent,/Enter both scores/);
  nodes['race-score-'+g.key+'-1'].value='104.21';
  submit();
  assert.match(nodes['race-output'].innerHTML,/1 game changed/);
  nodes['race-owner'].value='jeremy';
  nodes['race-owner'].onchange();
  assert.match(nodes['race-output'].innerHTML,/1 game changed/);
  assert.match(nodes['race-output'].innerHTML,/<h2>Jeremy<\/h2>/);
  nodes['race-reset'].onclick();
  assert.doesNotMatch(nodes['race-grid'].innerHTML,/104\.21/);
  assert.equal(JSON.stringify(data),initial);
});
