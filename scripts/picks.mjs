// One-time draft enrichment. Sleeper's "draft_slot" still refers to the
// original seat when a different roster makes the selection after a trade.
import assert from 'node:assert/strict';
import {readFile,writeFile,rename} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const json=async p=>JSON.parse(await readFile(p,'utf8'));

export function addOrigins(s,draft,picks,teams){
  const byId=new Map(teams.map(t=>[t.sleeperUserId,t.id]));
  const seats=new Map(Object.entries(draft.draft_order).map(([user,slot])=>[slot,byId.get(user)]));
  assert.equal(seats.size,12);
  assert.equal(new Set(seats.values()).size,12);
  assert.equal(String(draft.season),String(s.year));
  assert.equal(picks.length,s.draft.length);
  const seen=new Set();
  return s.draft.map(([number,round,who,player,pos,existing])=>{
    const pick=picks.find(v=>v.pick_no===number);
    assert.equal(pick.draft_id,draft.draft_id);
    assert.equal(pick.round,round);
    assert.equal(byId.get(pick.picked_by),who);
    const origin=seats.get(pick.draft_slot);
    assert.ok(origin&&(!existing||origin===existing));
    assert.ok(!seen.has(round+'-'+origin));
    seen.add(round+'-'+origin);
    return [number,round,who,player,pos,origin];
  });
}

async function refresh(){
  const teams=await json('data/teams.json'),history=await json('data/leagueHistory.json');
  const cache=process.env.DRAFT_CACHE;
  const changed=[];
  for(const path of ['data/archive.json','data/current.json']){
    const raw=await readFile(path,'utf8'), obj=JSON.parse(raw), sets=obj.seasons||obj;
    for(const s of sets){
      assert.ok(['dynasty','redraft'].includes(s.league));
      const id=history.find(h=>h.league===s.league&&h.year===s.year).sleeperLeagueId;
      assert.match(id,/^\d+$/);
      const request=async (endpoint,suffix)=>{
        if(cache)return json(cache+'/'+s.league+s.year+'_'+suffix+'.json');
        const response=await fetch('https://api.sleeper.app/v1/'+endpoint,{signal:AbortSignal.timeout(30000)});
        assert.ok(response.ok);
        return response.json();
      };
      const drafts=(await request('league/'+id+'/drafts','drafts')).filter(d=>d.league_id===id&&d.status==='complete'&&d.settings.rounds*12===s.draft.length);
      assert.equal(drafts.length,1);
      const picks=await request('draft/'+drafts[0].draft_id+'/picks','picks');
      s.draft=addOrigins(s,drafts[0],picks,teams);
    }
    // Keep unrelated archive formatting stable.
    let index=0;
    const updated=raw.replace(/^( +)"draft": \[\n[\s\S]*?^\1\]/gm,(_,indent)=>{
      const rows=sets[index++].draft.map(p=>indent+'  ['+p.map(v=>JSON.stringify(v)).join(', ')+']');
      return indent+'"draft": [\n'+rows.join(',\n')+'\n'+indent+']';
    });
    assert.deepEqual(JSON.parse(updated),obj);
    if(updated!==raw)changed.push([path,updated]);
  }
  for(const [file,body] of changed){
    await writeFile(file+'.tmp',body);
    await rename(file+'.tmp',file);
  }
  console.log('Verified original slots for both leagues. Updated '+changed.length+' files.');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await refresh();
