import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collectPostseason, parseBracket, preserveResults } from '../scripts/postseason.mjs';

const data = name => JSON.parse(readFileSync('data/'+name+'.json','utf8'));
const {seasons} = data('postseason');
const results = data('leagueHistory');
const key = s => s.year+' '+s.league;
test('Saved brackets cover both leagues, map all owners, and agree with title history',()=>{
  const expected=results.filter(s=>s.sleeperLeagueId);
  assert.equal(seasons.length,expected.length);
  assert.deepEqual(new Set(seasons.map(key)),new Set(expected.map(key)));
  const approved=new Set(data('teams').map(t=>t.id));
  for (const s of seasons) {
    const record=expected.find(h=>key(h)===key(s));
    const owners=new Set(s.seeds);
    assert.equal(owners.size,12);
    assert.ok(s.seeds.every(id=>approved.has(id)));
    const entrants=[];
    for (const bracket of [s.winners,s.losers]) {
      assert.equal(bracket.length,7);
      for (const g of bracket) {
        assert.equal(g.week,s.firstWeek+g.round-1);
        if (!g.fromA) entrants.push(g.a);
        if (!g.fromB) entrants.push(g.b);
        if (g.winner===null) {
          assert.equal(g.x,null);
          assert.equal(g.y,null);
          assert.equal(record.results.length,0);
        } else {
          assert.ok(Number.isFinite(g.x)&&Number.isFinite(g.y));
          const toilet=bracket===s.losers && s.toilet;
          if (g.x!==g.y) assert.equal(g.winner,(toilet ? g.x<g.y : g.x>g.y)?g.a:g.b);
        }
      }
    }
    assert.equal(entrants.length,12);
    assert.deepEqual(new Set(entrants),owners);
    if(record.results.length)assert.equal(s.winners.find(g=>g.place===1).winner,record.results.find(t=>t.place===1).teamId);
  }
});

// Generate realistic provider responses from a verified season, without external calls.
function fixture() {
  const s=seasons.find(s=>s.year===2025&&s.league==='redraft');
  const season=results.find(r=>key(r)===key(s));
  const teams=s.seeds.map((id,i)=>({id,sleeperUserId:String(i+100)}));
  const rosters=teams.map((t,i)=>({roster_id:i+1,owner_id:t.sleeperUserId}));
  const number=id=>s.seeds.indexOf(id)+1;
  const source=link=>link?{[link[0].toLowerCase()]:Number(link.slice(1))}:null;
  const api='league/'+season.sleeperLeagueId;
  const paths={
    [api]:{league_id:season.sleeperLeagueId,season:String(s.year),sport:'nfl',
      settings:{playoff_teams:6,playoff_round_type:0,playoff_type:0,playoff_week_start:15}},
    [api+'/rosters']:rosters
  };
  for(const kind of ['winners','losers']){
    paths[api+'/'+kind+'_bracket']=s[kind].map(g=>{
      const week=paths[api+'/matchups/'+g.week]??=[];
      for(const [id,score] of [[g.a,g.x],[g.b,g.y]]) week.push({
        roster_id:number(id),matchup_id:g.match+(kind==='losers'?7:0),points:score
      });
      return {m:g.match,r:g.round,p:g.place,w:number(g.winner),l:number(g.winner===g.a?g.b:g.a),
        t1:number(g.a),t2:number(g.b),t1_from:source(g.fromA),t2_from:source(g.fromB),
        t1_original:g.originalA?number(g.originalA):null,t2_original:g.originalB?number(g.originalB):null};
    });
  }
  return {s,paths,api,run:()=>collectPostseason(season,teams,s.seeds,async path=>paths[path])};
}

test('Importer honors commissioner bracket changes and explicit adjusted scores',async()=>{
  const {s,api,paths,run}=fixture();
  const first=paths[api+'/matchups/15'][0];
  first.custom_points=first.points;
  first.points=0;
  assert.deepEqual(await run(),s);
  assert.equal(s.winners.find(g=>g.originalA==='tom')?.a,'chris');
  first.custom_points=null;
  first.points=null;
  await assert.rejects(run(),/Missing playoff score/);
});

test('Rejects incomplete fields, bad score pairings, broken references, and changed history',async()=>{
  const {s,api,paths,run}=fixture();
  const list=paths[api+'/winners_bracket'];
  paths[api+'/matchups/15'][1].matchup_id=100;
  await assert.rejects(run(),/disagree/);
  assert.throws(()=>parseBracket(list.slice(1),null,null,15,false),/Incomplete bracket/);
  list[0].t1_from={w:5};
  await assert.rejects(run(),/Invalid bracket link/);
  assert.throws(()=>preserveResults([s],[]),/Dropped playoff season/);
  const changed=structuredClone(s);
  changed.winners[0].x+=1;
  assert.throws(()=>preserveResults([s],[changed]),/settled/);
});

test('Pending slots preserve both winner and loser links without reporting provisional scores',()=>{
  const {api,paths}=fixture();
  const raw=paths[api+'/winners_bracket'].map(g=>({
    ...g,w:null,l:null,t1:g.t1_from?null:g.t1,t2:g.t2_from?null:g.t2
  }));
  const games=parseBracket(raw,n=>'team'+n,new Map(),15,false);
  assert.ok(games.every(g=>g.winner===null&&g.x===null&&g.y===null));
  assert.equal(games[2].fromB,'W1');
  assert.equal(games[4].fromA,'L1');
  assert.equal(games[5].a,null);
});
