import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {optimize,scoreRoster,collectLineups} from '../scripts/lineups.mjs';

const read=key=>JSON.parse(readFileSync('data/'+key+'.json','utf8'));
const lineups=read('lineups'),current=read('current');
const snapshots=[...current.seasons,...read('archive')];
const candidates=(...rows)=>rows.map(([points,...positions],id)=>({id,points,positions}));

test('overlapping flex, superflex and hybrid positions use each player once',()=>{
  const roster=candidates([40,'QB','TE'],[38,'QB'],[29,'WR'],[27,'WR'],[4,'TE'],[2,'RB']);
  assert.equal(optimize(['QB','TE','FLEX','SUPER_FLEX'],roster),134);
  assert.equal(optimize(['SUPER_FLEX','FLEX','TE','QB'],roster.reverse()),134);
  assert.equal(optimize(['QB','RB','FLEX'],roster),80);
  assert.equal(optimize(['QB','K'],candidates([1.99,'QB'],[-2.50,'K'])),-0.51);
  assert.throws(()=>optimize(['QB','QB'],roster.slice(1,5)));
  assert.throws(()=>optimize(['QB'],[roster[0],roster[0]]),/Duplicate/);
  assert.throws(()=>optimize(['FLEX'],candidates([null,'WR'])),/Missing/);
  assert.throws(()=>optimize(['IDP'],roster),/Unknown/);
});

test('actual starter scores ignore commissioner adjustments and honor slot changes and vacancies',()=>{
  const info={a:{position:'TE'},b:{position:'QB'},c:{position:'K'}};
  const row={players:['a','b','c'],players_points:{a:3,b:8,c:-1},starters:['a','0'],points:3,custom_points:190};
  assert.deepEqual(scoreRoster(row,['QB','K'],info),[3,8]);
  assert.deepEqual(scoreRoster({...row,starters:['a','c'],points:2},['QB','K'],info),[2,7]);
  assert.throws(()=>scoreRoster({...row,points:5},['QB','K'],info),/disagree/);
});

test('reject unknown IDs before any network activity',async()=>{
  const s=current.seasons[0];
  await assert.rejects(collectLineups(s,[{...s,sleeperLeagueId:'123'}],[],{},()=>assert.fail('network')),/Unexpected season ID/);
  await assert.rejects(collectLineups({...s,league:'other'},[],[],{},()=>assert.fail('network')),/Unexpected league/);
});

test('all owner weeks and draft picks map back to their league with no missing values disguised as scores',()=>{
  assert.equal(lineups.seasons.length,snapshots.length);
  for(const s of snapshots){
    const row=lineups.seasons.find(v=>v.league===s.league&&v.year===s.year);
    assert.equal(row.through,s.through);
    assert.equal(Object.keys(row.owners).length,12);
    for(const [id,weeks] of Object.entries(row.owners)){
      assert.equal(weeks.length,s.through);
      for(const [i,[actual,best]] of weeks.entries()){
        assert.ok(Number.isFinite(actual)&&Number.isFinite(best)&&actual<=best);
        const game=s.games.find(([week,a,b])=>week===i+1&&(id===a||id===b));
        assert.ok(game);
        if(!row.adjusted?.[id]?.includes(i+1)){
          assert.equal(game[1]===id?game[3]:game[4],actual);
        }
      }
      if(Object.hasOwn(row.reported,id)){
        assert.ok(Number.isFinite(row.reported[id]));
        assert.notEqual(Math.round(row.reported[id]*100),weeks.reduce((acc,w)=>acc+Math.round(w[1]*100),0));
      }
    }
    assert.equal(Object.keys(row.players).length,s.draft.length);
    for(const [,,,name] of s.draft){
      const values=row.players[name];
      assert.equal(values.length,s.through);
      assert.ok(values.every(x=>x===null||Number.isFinite(x)));
    }
  }
});

test('ranking uses the ratio of totals, selection reveals weekly points and season links work',()=>{
  const badge=l=>l,labels={dynasty:'Dynasty',redraft:'Redraft'},sum=(arr,fn)=>arr.reduce((n,v)=>n+fn(v),0);
  const values=(...args)=>args.join(' ');
  const controls={lineupYear:{value:'2026'}};
  const both=['dynasty','redraft'];
  for(const league of both){
    const btn={dataset:{lineup:'bennyg'},setAttribute(){}};
    controls['lu-'+league]={btn,closest:()=>({querySelectorAll:()=>[btn]})};
  }
  const ctx=vm.createContext({lineups,formats:both,labels,year:2026,sum,location:{},badge,
    name:v=>v,owner:v=>v,table:values,tr:values,title:values,choose:values,formatTabs:values,empty:values,
    fixed:n=>n.toFixed(2),pct:(a,b)=>(100*a/b).toFixed(1)+'%',inFormat:()=>true,$:key=>controls[key]});
  vm.runInContext(readFileSync('src/lineups.js','utf8'),ctx);
  const [top]=ctx.lineupRankings({owners:{a:[[5,10],[90,90]],b:[[9,10],[90,95]]}});
  assert.equal(top.id,'a');
  assert.equal(top.ratio,.95);
  assert.equal(top.perfect,1);
  const view=ctx.lineupView('both',2026);
  assert.equal((view.match(/data-lineup=/g)||[]).length,24);
  assert.doesNotMatch(view,/NaN|undefined/);
  assert.match(ctx.lineupView('both','2022'),/No 2022 Redraft/);
  ctx.bindLineup('both','2026');
  const panel=controls['lu-dynasty'];
  panel.btn.onclick();
  assert.match(panel.innerHTML,/bennyg/);
  assert.match(panel.innerHTML,/Week 14/);
  controls.lineupYear.value='2023';
  controls.lineupYear.onchange();
  assert.equal(ctx.location.hash,'#lineups/both/2023');
});
