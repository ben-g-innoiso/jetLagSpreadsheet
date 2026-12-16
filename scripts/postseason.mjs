import assert from 'node:assert/strict';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { ids } from './refresh.mjs';

const read = async file => JSON.parse(await readFile('data/'+file+'.json','utf8'));
const pairKey = s => s.league+' '+s.year;
const branches = ['winners','losers'];
async function get(path) {
  const response = await fetch('https://api.sleeper.app/v1/'+path, { signal:AbortSignal.timeout(30000) });
  if (!response.ok) throw Error('Sleeper bracket request returned HTTP '+response.status);
  return response.json();
}

// Sleeper match numbers are local to each bracket, not the IDs in /matchups.
// The existing two leagues both use a six-team, three-week playoff with two byes.
export function parseBracket(raw, owner, scores, firstWeek, toilet) {
  assert.equal(raw?.length, 7, 'Incomplete bracket');
  const games = [];
  const field = new Set();
  for (const m of [...raw].sort((a,b)=>a.m-b.m)) {
    assert.equal(m.m,games.length+1,'Duplicate or missing playoff game');
    assert.equal(m.r,[1,1,2,2,2,3,3][m.m-1],'Unsupported round structure');
    assert.equal(m.p??null,[null,null,null,null,5,1,3][m.m-1],'Unsupported placement game');
    const week = firstWeek + m.r - 1;
    function slot(key) {
      const value = m[key], team = Number.isInteger(value) ? owner(value) : null;
      const source = m[key+'_from'] ?? (typeof value === 'object' ? value : null);
      if (!source) {
        assert.ok(team && !field.has(team),'Missing or repeated playoff entrant');
        field.add(team);
        return [team,null];
      }
      const ref = source.w ?? source.l;
      const prior = games[ref-1];
      assert.ok(Number.isInteger(ref) && prior?.round === m.r-1,'Invalid bracket link');
      assert.ok((source.w!=null)!==(source.l!=null));
      const winner = prior.winner;
      const loser = !winner ? null : winner===prior.a ? prior.b : prior.a;
      const expected = source.w!=null ? winner : loser;
      assert.ok(!team || team===expected,'Conflicting bracket progression');
      return [expected,(source.w!=null?'W':'L')+ref];
    }
    const [a,fromA] = slot('t1'), [b,fromB] = slot('t2');
    assert.ok(!a || a!==b);
    const game = {match:m.m,round:m.r,week,a,b,x:null,y:null,winner:null,fromA,fromB,place:m.p??null};
    if (m.t1_original!=null) game.originalA = owner(m.t1_original);
    if (m.t2_original!=null) game.originalB = owner(m.t2_original);
    // No placeholder zeros or partial scores. Sleeper must have settled both slots.
    assert.equal(m.w==null,m.l==null,'Unsettled result');
    if (m.w!=null) {
      assert.ok(a && b);
      const winner=owner(m.w), other=owner(m.l);
      assert.deepEqual(new Set([a,b]),new Set([winner,other]),'Invalid advancing owner');
      const rows=scores.get(week), left=rows?.get(a), right=rows?.get(b);
      assert.ok(left?.matchup_id && left.matchup_id===right?.matchup_id,'Matchup and bracket disagree');
      const x=left.custom_points??left.points, y=right.custom_points??right.points;
      assert.ok(Number.isFinite(x) && Number.isFinite(y),'Missing playoff score');
      // In the Toilet Bowl, Sleeper marks the lower-scoring owner as the advancer.
      if (x!==y) assert.equal(winner, (toilet ? x<y : x>y) ? a : b,'Score and bracket disagree');
      Object.assign(game,{winner,x,y});
    }
    games.push(game);
  }
  assert.equal(field.size,6);
  return games;
}

export async function collectPostseason(season, teams, seeds, request=get) {
  const {league,year,sleeperLeagueId:id}=season;
  assert.ok(Object.hasOwn(ids,league) && /^\d+$/.test(id));
  const path='league/'+id;
  const [info,rosters,winners,losers]=await Promise.all(
    ['', '/rosters','/winners_bracket','/losers_bracket'].map(s=>request(path+s))
  );
  assert.equal(info.league_id,id);
  assert.equal(String(info.season),String(year));
  assert.equal(info.sport,'nfl');
  const settings=info.settings;
  assert.equal(settings.playoff_teams,6);
  assert.equal(settings.playoff_round_type,0,'Only single-week rounds are supported');
  assert.equal(settings.playoff_type,0,'Recheck consolation rules before importing a changed format');
  assert.equal(settings.playoff_week_start,15);
  const firstWeek=settings.playoff_week_start;
  const mapping=new Map();
  for (const r of rosters) {
    const o=teams.find(t=>t.sleeperUserId && t.sleeperUserId===r.owner_id);
    assert.ok(o && Number.isInteger(r.roster_id) && !mapping.has(r.roster_id),'Unknown or duplicate roster');
    mapping.set(r.roster_id,o.id);
  }
  assert.equal(mapping.size,12);
  assert.equal(seeds.length,12);
  assert.equal(new Set(seeds).size,12);
  assert.deepEqual(new Set(mapping.values()),new Set(seeds),'Season owners and rosters disagree');
  const owner = r => {
    assert.ok(mapping.has(r),'Unknown playoff roster');
    return mapping.get(r);
  };
  const weeks=new Set([...winners,...losers].filter(m=>m.w!=null).map(m=>firstWeek+m.r-1));
  const scores=new Map();
  await Promise.all([...weeks].map(async week=>{
    assert.ok(Number.isInteger(week) && week>=15 && week<=17);
    const rows=await request(path+'/matchups/'+week);
    const weekScores=new Map(rows.map(row=>[owner(row.roster_id),row]));
    assert.equal(weekScores.size,rows.length,'Duplicate matchup score');
    scores.set(week,weekScores);
  }));
  const record={league,year,firstWeek,seeds,toilet:true,
    winners:parseBracket(winners,owner,scores,firstWeek,false),
    losers:parseBracket(losers,owner,scores,firstWeek,true)};
  const all=[...record.winners,...record.losers];
  assert.equal(new Set(all.flatMap(g=>[g.a,g.b]).filter(Boolean)).size,12,'Brackets overlap');
  if (season.results.length) {
    assert.ok(all.every(g=>g.winner),'Historical result missing');
    const champion=season.results.find(t=>t.place===1)?.teamId;
    assert.equal(record.winners.find(g=>g.place===1).winner,champion,'Champion disagrees with the archive');
  }
  return record;
}

export function preserveResults(old, next) {
  for (const s of old) {
    const fresh=next.find(n=>pairKey(s)===pairKey(n));
    assert.ok(fresh,'Dropped playoff season');
    for(const kind of branches) for(const g of s[kind]){
      const match=fresh[kind].find(m=>m.match===g.match);
      assert.ok(match,'Playoff game disappeared');
      if (g.winner) assert.deepEqual(match,g,'A settled playoff result changed. Review before replacing it.');
    }
  }
}

export async function refreshPostseason({history=false,request=get}={}) {
  const [teams,results,current,previous]=await Promise.all(
    ['teams','leagueHistory','current','postseason'].map(read)
  );
  const year=current.seasons[0].year;
  for (const [league,id] of Object.entries(ids)) {
    assert.equal(results.find(s=>s.league===league && s.year===year)?.sleeperLeagueId,id);
  }
  const targets=results.filter(s=>s.sleeperLeagueId && (s.year===year || (history && s.year<year)));
  const byKey=new Map(previous.seasons.map(s=>[pairKey(s),s]));
  for (const target of targets) {
    const {league}=target;
    const currentSeason=current.seasons.find(s=>s.league===league);
    const now=target.year===year;
    if (now && currentSeason.through<14) continue;
    const seeds=now
      ? [...currentSeason.standings].sort((a,b)=>a.rank-b.rank).map(t=>t.id)
      : [...target.results].sort((a,b)=>a.regularSeasonRank-b.regularSeasonRank).map(t=>t.teamId);
    const fresh=await collectPostseason(target,teams,seeds,request);
    byKey.set(pairKey(target),fresh);
  }
  const seasons=[...byKey.values()].sort((a,b)=>b.year-a.year||a.league.localeCompare(b.league));
  preserveResults(previous.seasons,seasons);
  const asOf=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Denver'});
  const file='data/postseason.json';
  await writeFile(file+'.tmp',JSON.stringify({asOf,seasons})+'\n');
  await rename(file+'.tmp',file);
  console.log('Validated '+seasons.length+' playoff seasons.');
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  await refreshPostseason({history:process.argv.includes('--history')});
}
