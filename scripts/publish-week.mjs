import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const read=p=>readFile(p,'utf8');
const json=async name=>JSON.parse(await read(`data/${name}.json`));
const save=(name,obj)=>writeFile(`data/${name}.json`,JSON.stringify(obj,null,2)+'\n');
// A digest detects corrections. Reviewed text is retired if the underlying facts change.
async function publishWeek(){
  const [current,post,boxes,community,issues]=await Promise.all(['current','postseason','boxes','community','editions'].map(json));
  const ctx=vm.createContext({});
  for(const file of ['app','club','analytics','weekly'])vm.runInContext((await read(`src/${file}.js`)).split('async function boot(')[0],ctx);
  ctx.post=post;
  vm.runInContext('postseason=post',ctx);
  const lockedAt=new Date().toISOString();
  const last=Math.min(...current.seasons.map(s=>ctx.wkLast(s)));
  const y=current.seasons[0].year;
  const cutoff=new Date(Date.UTC(y,8,1));
  cutoff.setUTCDate(1+(8-cutoff.getUTCDay())%7+3);
  for(const s of current.seasons){
    const b=ctx.wkPost(s);
    const newPicks=ctx.clubFreeze(s,b,lockedAt,community.picks);
    // No backfills. The Thursday at 00:00 UTC before each slate is a conservative deadline.
    community.picks.push(...newPicks.filter(p=>Date.parse(p.lockedAt)<cutoff.getTime()+(p.week-1)*604800000));
  }
  for(let w=1;w<=last;w++){
    const results=current.seasons.map(s=>{
      const b=ctx.wkPost(s);
      const weekData=boxes.seasons.find(t=>t.year===y&&t.league===s.league)?.weeks[w-1];
      assert.ok(weekData,'Missing box scores');
      const games=w<=14?s.games.filter(([wk])=>wk===w):[...b.winners,...b.losers].filter(t=>t.week===w).map(g=>[g.week,g.a,g.b,g.x,g.y,g.winner]);
      return [s.league,games.map(g=>{
        assert.ok(weekData[g[1]]&&weekData[g[2]],'A completed game is missing a lineup');
        return [...g,weekData[g[1]],weekData[g[2]]];
      })];
    });
    let entry=issues.find(item=>item.year===y&&item.week===w);
    if(!entry){entry={year:y,week:w};issues.push(entry);}
    const digest=createHash('sha256').update(JSON.stringify(results)).digest('hex');
    if(entry.digest&&entry.digest!==digest){
      entry.revised=current.asOf;
      delete entry.copy;
      console.log(`Score correction in ${y} W${w}. Recheck editorial copy in git history.`);
    }
    entry.digest=digest;
    entry.published??=current.asOf;
  }
  assert.ok(!issues.some(e=>e.year===y&&e.week>last),'Previously published week no longer complete');
  await save('editions',issues.sort((a,b)=>a.year-b.year||a.week-b.week));
  await save('community',community);
  console.log(`Jet Lag Weekly verified through ${y} W${last}.`);
}
await publishWeek();
