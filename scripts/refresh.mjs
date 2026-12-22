import assert from 'node:assert/strict';
import {readFile, writeFile, rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

// Only these two 2026 leagues may be imported. Review both IDs at rollover.
export const ids={dynasty:'1312482000380108800',redraft:'1389344537117220864'};
const root='https://api.sleeper.app/v1/';
const cents=n=>Math.round(n*100);
const points=(row,key)=>row[key]+(row[key+'_decimal']||0)/100;
// Sleeper reports potential points separately from the actual standings score.
export function sleeperMaxPF({ppts,ppts_decimal=0}){
  if(ppts==null)return null;
  assert.ok(Number.isInteger(ppts)&&ppts>=0&&Number.isInteger(ppts_decimal)&&
    ppts_decimal>=0&&ppts_decimal<100,'Invalid Max PF');
  return (ppts*100+ppts_decimal)/100;
}
const read=async name=>JSON.parse(await readFile(`data/${name}.json`,'utf8'));
async function get(path){
  const response=await fetch(root+path,{signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error(`Sleeper ${response.status} for ${path}`);
  return response.json();
}
function validate(s,previous){
  assert.equal(s.year,2026);
  assert.ok(Object.hasOwn(ids,s.league));
  assert.equal(s.standings.length,12);
  const players=new Set(s.standings.map(r=>r.id));
  assert.equal(players.size,12);
  assert.ok(!players.has(undefined));
  assert.ok(Number.isInteger(s.through)&&s.through>=previous.through&&s.through<=14);
  assert.equal(s.games.length,s.through*6);
  for(let w=1;w<=s.through;w++){
    const games=s.games.filter(g=>g[0]===w);
    assert.equal(games.length,6);
    assert.deepEqual(new Set(games.flatMap(g=>[g[1],g[2]])),players);
  }
  for(const r of s.standings){
    let w=0,l=0,t=0,pf=0,pa=0;
    for(const [,a,b,x,y] of s.games){
      if(a!==r.id&&b!==r.id)continue;
      assert.ok(Number.isFinite(x)&&Number.isFinite(y));
      const [p,q]=a===r.id?[cents(x),cents(y)]:[cents(y),cents(x)];
      pf+=p;pa+=q;
      if(p>q)w++;else if(p<q)l++;else t++;
    }
    assert.deepEqual([w,l,t,pf,pa],[r.w,r.l,r.t,cents(r.pf),cents(r.pa)],'Score mismatch for '+r.id);
  }
  assert.equal(s.draft.length,previous.draft.length);
  assert.equal(new Set(s.draft.map(p=>p[0])).size,s.draft.length);
  assert.ok(s.draft.every(p=>players.has(p[2])&&p[3]&&p[4]));
  const trades=new Set(s.trades.map(t=>t.id));
  assert.equal(trades.size,s.trades.length);
  assert.ok(previous.trades.every(t=>trades.has(t.id)),'Existing trade missing');
  for(const t of s.trades){
    assert.ok(t.id&&Object.keys(t.got).length>=2);
    for(const [id,assets] of Object.entries(t.got)){
      assert.ok(players.has(id)&&assets.length,'Missing owner or asset');
      for(const item of assets)assert.ok(Array.isArray(item)?item[0]&&item[1]&&players.has(item[2]):typeof item==='string'&&item.length);
    }
  }
}

async function collect(league,teams,previous,request,players){
  assert.ok(Object.hasOwn(ids,league));
  const id=ids[league],api=`league/${id}`;
  const info=await request(api);
  assert.equal(info.league_id,id);
  assert.equal(String(info.season),'2026');
  assert.equal(info.settings.playoff_week_start,15);
  const rosters=await request(api+'/rosters');
  const mapping=new Map();
  const standings=rosters.map(r=>{
    const owner=teams.find(t=>t[league+'Active']&&t.sleeperUserId===r.owner_id);
    assert.ok(owner,`Unknown ${league} roster ${r.roster_id}`);
    mapping.set(r.roster_id,owner.id);
    const v=r.settings;
    const row={id:owner.id,w:v.wins,l:v.losses,t:v.ties,pf:points(v,'fpts'),pa:points(v,'fpts_against')};
    if(league==='dynasty')row.maxPF=sleeperMaxPF(v);
    return row;
  }).sort((a,b)=>(b.w+b.t/2)-(a.w+a.t/2)||b.pf-a.pf);
  standings.forEach((v,i)=>{v.rank=i+1;});
  const owner=k=>{assert.ok(mapping.has(k),'Unknown roster '+k);return mapping.get(k);};
  const through=standings[0].w+standings[0].l+standings[0].t;
  assert.ok(through>=previous.through&&through<=14);
  const games=[],trades=[];
  for(let week=1;week<=through;week++){
    const matches=new Map();
    for(const m of await request(api+'/matchups/'+week)){
      assert.ok(m.matchup_id);
      if(!matches.has(m.matchup_id))matches.set(m.matchup_id,[]);
      matches.get(m.matchup_id).push([owner(m.roster_id),m.custom_points??m.points]);
    }
    for(const pair of matches.values()){
      assert.equal(pair.length,2);
      const [[a,x],[b,y]]=pair;
      games.push([week,a,b,x,y]);
    }
  }
  for(let week=1;week<=18;week++){
    for(const t of await request(api+'/transactions/'+week)){
      if(t.type!=='trade'||t.status!=='complete')continue;
      const got=Object.fromEntries(t.roster_ids.map(r=>[owner(r),[]]));
      for(const [key,r] of Object.entries(t.adds||{})){
        const player=players[key];
        assert.ok(player,'Unknown player '+key);
        got[owner(r)].push(player.full_name||player.last_name||player.team);
      }
      for(const p of t.draft_picks||[]){
        assert.ok(got[owner(p.previous_owner_id)],'Pick sender missing');
        got[owner(p.owner_id)].push([Number(p.season),p.round,owner(p.roster_id)]);
      }
      trades.push({id:t.transaction_id,date:new Date(t.status_updated??t.created).toISOString().slice(0,10),got});
    }
  }
  // The completed drafts are immutable. Do not replace them during weekly updates.
  const s={year:2026,league,through,standings,games,draft:previous.draft,trades:trades.sort((a,b)=>b.date.localeCompare(a.date))};
  if(through<14){
    s.schedule=[];
    for(let w=through+1;w<=14;w++){
      const matches=new Map();
      for(const m of await request(api+'/matchups/'+w)){
        if(!m.matchup_id)continue;
        const pair=matches.get(m.matchup_id)||[];
        pair.push(owner(m.roster_id));
        matches.set(m.matchup_id,pair);
      }
      for(const pair of matches.values())if(pair.length===2)s.schedule.push([w,...pair]);
    }
  }
  validate(s,previous);
  return s;
}
async function refresh(directory,request=get){
  const [teams,previous,archive]=await Promise.all(['teams','current','leagueHistory'].map(read));
  for(const [league,id] of Object.entries(ids)){
    assert.equal(archive.find(s=>s.league===league&&s.year===2026)?.sleeperLeagueId,id);
  }
  const players=directory??await request('players/nfl'),seasons=[];
  for(const league of Object.keys(ids)){
    const old=previous.seasons.find(s=>s.league===league);
    seasons.push(await collect(league,teams,old,request,players));
  }
  const asOf=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Denver'});
  const json=JSON.stringify({...previous,asOf,seasons},null,2).replace(/\[\n +(\d+),\n +([^\[\]{}]*?)\n +\]/g,(_,a,b)=>'['+a+', '+b.replace(/\n +/g,' ')+']');
  await writeFile('data/current.json.tmp',json+'\n');
  await rename('data/current.json.tmp','data/current.json');
  console.log('Checked both leagues. Review data/current.json before committing.');
}

export {collect,validate,refresh,get};
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await refresh();
