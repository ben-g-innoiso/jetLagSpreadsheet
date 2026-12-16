import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(p,'utf8');
const files=['teams','leagueHistory','archive','current','postseason','boxes'];
const data=Object.fromEntries(files.map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
function client(snapshot=data,nodes={}){
  const ctx=vm.createContext({console,location:{},document:{getElementById:k=>nodes[k]}});
  for(const k of ['box','museum','legends','app'])vm.runInContext(read('src/'+k+'.js').split('async function boot(')[0],ctx);
  ctx.initialize(snapshot);
  return ctx;
}
const ctx=client();
const modes=['lineup','uncrowned','runs','rivalries','records'];

test('legends handle hostile and absent routes, missing archives and owner filters',()=>{
  const attack='"><script>alert(1)</script>';
  for(const f of ['both','dynasty','redraft',attack])for(const mode of [...modes,'__proto__',attack]){
    const html=ctx.legendsView(f,mode,attack,attack);
    assert.doesNotMatch(html,/NaN|undefined|Infinity|<script|<img/);
    assert.equal(html.match(/<h1>/g).length,1);
    ctx.bindLegends(f,mode);
  }
  const bare=client({...data,boxes:undefined,postseason:undefined});
  for(const mode of modes)assert.doesNotMatch(bare.legendsView('dynasty',mode,'2015'),/NaN|undefined|Infinity/);
  assert.match(ctx.legendsView('dynasty','lineup','2026','tom'),/No complete lineup for Tom/);
  const nodes={lgYear:{value:'2023'},lgOwner:{value:'jeremy'}};
  const app=client(data,nodes);
  app.bindLegends('dynasty','lineup','2026','tom');
  nodes.lgYear.onchange();
  assert.equal(app.location.hash,'#legends/dynasty/lineup/2023/jeremy');
  nodes.lgOwner.value=attack;
  nodes.lgOwner.onchange();
  assert.doesNotMatch(app.location.hash,/script/);
});

test('lineups use distinct eligible players and their actual highest start for this owner and format',()=>{
  for(const l of ['dynasty','redraft'])for(const y of [2023,2025,2026]){
    const seasons=data.boxes.seasons.filter(s=>s.league===l&&s.year<=y);
    const board=ctx.legendsLineups(l,y);
    assert.equal(board.length,12);
    for(const t of board){
      const peaks=new Map();
      for(const s of seasons)for(const week of s.weeks){
        for(const [pid,points] of (week[t.id]||[]).slice(0,s.slots.length)){
          if(pid!=='0')peaks.set(pid,Math.max(peaks.get(pid)??-Infinity,Math.round(points*100)));
        }
      }
      assert.equal(new Set(t.starters.map(p=>p.id)).size,t.slots.length);
      assert.equal(t.total,t.starters.reduce((n,p)=>n+p.cents,0));
      assert.ok(t.total>=t.best.cents);
      for(const [i,p] of t.starters.entries()){
        assert.equal(p.cents,peaks.get(p.id));
        const s=seasons.find(s=>s.year===p.year);
        assert.ok(s.weeks[p.week-1][t.id].slice(0,s.slots.length).some(([id,v])=>id===p.id&&Math.round(v*100)===p.cents));
        const slot=t.slots[i],positions=slot==='FLEX'?['RB','TE','WR']:slot==='SUPER_FLEX'?['QB','RB','TE','WR']:[slot];
        assert.ok(positions.includes(p.pos)||slot===p.slot);
      }
    }
  }
  const html=ctx.legendsView('both','lineup','2025','jeremy');
  assert.match(html,/#11563b/);
  assert.match(html,/#ffd526/);
  assert.equal(html.match(/href="#players\//g).length,20);
  assert.doesNotMatch(html,/#(?:box|players)\/\w+\/(?:\w+\/)?2026\//);
});

test('no open or championship season can be uncrowned and ranks account for shorter seasons',()=>{
  const rows=ctx.legendsUncrowned('both',2025);
  assert.equal(rows.length,data.leagueHistory.filter(s=>s.year<=2025).reduce((n,s)=>n+s.results.length-1,0));
  for(const [i,r] of rows.entries()){
    assert.ok(r.place>1);
    assert.equal(r.rate,r.wins/(r.wins+r.losses));
    if(i)assert.ok(rows[i-1].rate>=r.rate);
  }
  assert.equal(rows[0].id,'david');
  assert.equal(rows[0].year,2023);
  assert.equal(rows[0].loss.opp,'fuzzy');
  assert.equal(rows[0].loss.margin,-1572);
  assert.match(ctx.legendsView('redraft','uncrowned','2015','krick'),/2015 Redraft/);
});

test('title runs count only complete elimination paths with real wins, no byes or placement games',()=>{
  const runs=ctx.legendsRuns('both',2025);
  assert.equal(runs.length,7);
  assert.equal(runs[0].avg,8734);
  assert.equal(runs[0].id,'jaylos');
  for(const r of runs){
    assert.ok(r.wins.length===2||r.wins.length===3);
    assert.equal(r.wins.at(-1).place,1);
    assert.equal(r.avg,r.wins.reduce((n,g)=>n+g.margin,0)/r.wins.length);
    assert.ok(r.wins.every(g=>g.winner===r.id&&(!g.place||g.place===1)));
  }
  const altered=structuredClone(data);
  const bracket=altered.postseason.seasons.find(s=>s.league==='redraft'&&s.year===2025);
  bracket.winners.find(g=>g.place===1).winner=null;
  assert.equal(client(altered).legendsRuns('both',2025).length,6);
  assert.equal(ctx.legendsRuns('redraft',2022).length,0);
});

test('rivalry histories reconcile every official score including adjustments, cutoff and postseason placement',()=>{
  const pairs=ctx.legendsRivals('redraft',2024);
  const games=vm.runInContext("games.filter(g=>g.league==='redraft'&&g.year<=2024)",ctx);
  const post=data.postseason.seasons.filter(s=>s.league==='redraft'&&s.year<=2024).flatMap(s=>s.winners);
  assert.equal(pairs.reduce((n,r)=>n+r.log.length,0),games.length+post.length);
  for(const r of pairs){
    assert.equal(r.w+r.l+r.t,r.log.length);
    assert.equal(Math.abs(r.closest.margin),Math.min(...r.log.map(g=>Math.abs(g.margin))));
    assert.equal(r.exchanged,r.log.length-Math.abs(r.w-r.l));
    assert.ok(r.log.every(g=>g.league==='redraft'&&g.year<=2024));
  }
  const corrected=pairs.flatMap(r=>r.log).find(g=>g.year===2024&&g.week===3&&[g.a,g.b].includes('david'));
  assert.equal(corrected.a==='david'?corrected.x:corrected.y,112);
});

test('record watch respects shared leaders, current wins, byes and official bracket replacements',()=>{
  const red=ctx.legendsWatch('redraft',2026);
  const wins=red.find(r=>r.key==='wins');
  const total=team=>data.leagueHistory.filter(s=>s.league==='redraft'&&s.year<2026)
    .reduce((sum,s)=>sum+(s.results.find(t=>t.teamId===team.id)?.wins||0),team.w);
  assert.equal(wins.max,Math.max(...data.current.seasons.find(s=>s.league==='redraft').standings.map(total)));
  const old=ctx.legendsWatch('redraft',2025);
  const rings=old.find(r=>r.key==='rings');
  assert.deepEqual([...rings.leaders].sort(),['connor','jaylos','jeremy']);
  assert.ok(old.every(r=>r.chasers.every(t=>!t.reachable&&t.gap===r.max-t.value)));
  const bracket=structuredClone(data.postseason.seasons.find(s=>s.year===2026&&s.league==='dynasty'));
  bracket.winners.forEach(g=>g.winner=null);
  assert.equal(ctx.legendsRemaining(bracket,'chris'),3);
  assert.equal(ctx.legendsRemaining(bracket,'connor'),0);
  assert.equal(ctx.legendsRemaining(bracket,'david'),2);
  bracket.winners.find(g=>g.round===1&&[g.a,g.b].includes('chris')).winner='gil';
  assert.equal(ctx.legendsRemaining(bracket,'chris'),0);
});
