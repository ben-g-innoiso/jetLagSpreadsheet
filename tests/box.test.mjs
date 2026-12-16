import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {compactBox,preserveBoxes} from '../scripts/boxes.mjs';

const read=file=>readFileSync(file,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','archive','current','lineups','boxes','office','postseason']
  .map(file=>[file,JSON.parse(read('data/'+file+'.json'))]));
function client(snapshot=data,nodes={}){
  const ctx=vm.createContext({boxes:snapshot.boxes,office:snapshot.office,location:{},document:{getElementById:id=>nodes[id]}});
  for(const file of ['box','app'])vm.runInContext(read('src/'+file+'.js').split('\nboot().catch')[0],ctx);
  ctx.initialize(snapshot);
  return ctx;
}

test('each settled game has two verified boxes, including corrections, with no scores on byes',()=>{
  const ctx=client();
  let regular=0,post=0,adjustments=0;
  assert.equal(data.boxes.seasons.length,9);
  for(const s of data.boxes.seasons){
    const matches=t=>t.year===s.year&&t.league===s.league;
    const lu=data.lineups.seasons.find(matches);
    const finals=data.postseason.seasons.find(matches);
    const settled=[...finals.winners,...finals.losers].filter(g=>g.winner);
    assert.equal(s.weeks.length,Math.max(lu.through,...settled.map(g=>g.week)));
    for(const [i,week] of s.weeks.entries()){
      const list=ctx.bxGames(s,i+1);
      assert.deepEqual(new Set(Object.keys(week)),new Set(list.flatMap(g=>[g.a,g.b])));
      const seen=new Set();
      for(const [owner,row] of Object.entries(week)){
        for(const [id,pts] of row){
          if(id==='0'){assert.equal(pts,0);continue;}
          assert.ok(data.boxes.players[id]?.[0]&&Number.isFinite(pts));
          assert.ok(!seen.has(id));
          seen.add(id);
        }
        const {starters,optimal,swap}=ctx.bxAnalyze(s.slots,row);
        const actual=ctx.bxPoints(starters),best=ctx.bxPoints(optimal);
        assert.equal(starters.length,s.slots.length);
        assert.ok(best>=actual);
        if(swap)assert.ok(swap.gain<=Math.round((best-actual)*100));
        const g=list.find(g=>g.a===owner||g.b===owner);
        const score=g.a===owner?g.x:g.y;
        if(i<lu.through){
          regular++;
          assert.deepEqual([actual,best],lu.owners[owner][i]);
          if(actual!==score){
            adjustments++;
            assert.ok(lu.adjusted[owner]?.includes(i+1));
          }
        }else{
          post++;
          assert.ok(g.winner);
          if(s.year<2026)assert.equal(actual,score);
        }
      }
    }
  }
  assert.equal(regular,1512);
  assert.ok(post>=196);
  assert.ok(adjustments>=6);
});

test('single substitution can reseat a flex player and cannot erase a negative starter without a replacement',()=>{
  const ctx=client();
  const players={a:['A','WR'],b:['B','WR'],c:['C','TE'],d:['D','K']};
  const result=ctx.bxAnalyze(['WR','FLEX','K'],[['a',0.01],['b',8],['d',-2],['c',9.23]],players);
  assert.equal(result.swap.gain,922);
  assert.equal(result.swap.drop.id,'a');
  assert.equal(result.swap.add.id,'c');
  assert.equal(ctx.bxPoints(result.optimal),15.23);
  const vacancy=ctx.bxAnalyze(['WR','K'],[['a',4],['0',0],['d',-1]],players);
  assert.equal(vacancy.swap,null);
  assert.equal(ctx.bxPoints(vacancy.optimal),4);
});

test('guard mismatched starter totals, corrections and changed settled rows',()=>{
  const row={players:['1','2'],starters:['1','0'],players_points:{1:8,2:7},points:8,custom_points:17};
  const pack=(r,total,official)=>compactBox(r,['QB','K'],{1:{position:'QB'},2:{position:'K'}},total,official);
  assert.deepEqual(pack(row,8,17),[['1',8],['0',0],['2',7]]);
  assert.throws(()=>pack(row,8,8),/official/);
  assert.throws(()=>pack(row,7,17),/lineup/);
  const changed=structuredClone(data.boxes.seasons);
  changed[0].weeks[0].bennyg[0][1]+=1;
  assert.throws(()=>preserveBoxes(data.boxes,changed),/changed player/);
  assert.throws(()=>preserveBoxes(data.boxes,[]),/Missing box/);
});

test('box pages distinguish adjusted scores and the Toilet Bowl, clean malformed hashes and navigate weeks',()=>{
  const nodes={bxYear:{value:'2025'},bxWeek:{value:'17'}};
  const ctx=client(data,nodes);
  const redraft=ctx.boxView('redraft','2024','3','david');
  assert.match(redraft,/84.28/);assert.match(redraft,/112.00/);assert.match(redraft,/commissioner/);
  assert.match(redraft,/Optimal/);assert.match(redraft,/Best single swap/);assert.match(redraft,/All-play/);
  const s=data.postseason.seasons.find(v=>v.year===2025&&v.league==='dynasty');
  assert.match(ctx.boxView('dynasty',2025,17,s.losers.at(-1).a),/Lower score advances/);
  for(const html of [redraft,ctx.boxView('both','a','<x>','<x>'),ctx.playersView('both','<x>')]){
    assert.doesNotMatch(html,/NaN|Infinity|undefined|<x>/);
    assert.equal((html.match(/<h1>/g)||[]).length,1);
  }
  ctx.bindBox('dynasty',2026,14,'bennyg');nodes.bxWeek.onchange();
  assert.equal(ctx.location.hash,'#box/dynasty/2025/17/bennyg');
  const empty=client({...data,boxes:undefined,office:undefined});
  assert.match(empty.boxView('both'),/No settled/);
  assert.match(empty.playersView('both'),/No player records/);
});

test('player logs separate formats, bench and opponent filters and connect picks by ID',()=>{
  const nodes={bxSearch:{value:'D.J. Moore'},bxPos:{value:'all'},bxResults:{}};
  const ctx=client(data,nodes);
  const index=ctx.bxIndex('both');
  const p=index.find(v=>v.id==='4046');
  assert.deepEqual(Array.from(p.rows.filter(r=>r.s.year===2026&&r.w===14),r=>r.slot||'bench'),['QB','bench']);
  const dj=ctx.playersView('both','4983','2026','bennyg');
  assert.match(dj,/#box\/redraft\/2026\/14\/bennyg/);
  assert.match(dj,/Against ·/);
  assert.match(dj,/Draft history/);
  assert.match(dj,/Trade tree/);
  ctx.bindPlayers('both');
  nodes.bxSearch.oninput();
  assert.match(nodes.bxResults.innerHTML,/DJ Moore/);
  assert.doesNotMatch(nodes.bxResults.innerHTML,/Patrick Mahomes/);
  nodes.bxPos.value='K';nodes.bxPos.onchange();
  assert.match(nodes.bxResults.innerHTML,/No players/);
});
