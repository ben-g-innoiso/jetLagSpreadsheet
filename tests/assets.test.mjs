import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {addOrigins} from '../scripts/picks.mjs';

const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','archive','current','lineups','office','boxes'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const seasons=[...data.archive,...data.current.seasons];
const nodes={},ctx=vm.createContext({document:{getElementById:id=>nodes[id]},location:{hash:''}});
for(const file of ['assets','draftvalue','app'])vm.runInContext(read('src/'+file+'.js').split('async function boot(')[0],ctx);
ctx.initialize(data);
test('draft slots follow the original seat even after a pick changes hands',()=>{
  const teams=Array.from({length:12},(_,i)=>({id:'o'+i,sleeperUserId:'user'+i}));
  const draft={season:2026,draft_id:'x',draft_order:Object.fromEntries(teams.map((t,i)=>[t.sleeperUserId,i+1]))};
  const s={year:2026,draft:[[1,1,'o4','Receiver','WR']]};
  const pick={pick_no:1,draft_id:'x',round:1,picked_by:'user4',draft_slot:1};
  assert.equal(addOrigins(s,draft,[pick],teams)[0][5],'o0');
  assert.throws(()=>addOrigins(s,draft,[{...pick,picked_by:'user8'}],teams));
  assert.throws(()=>addOrigins(s,draft,[{...pick,draft_slot:20}],teams));
  const db=ctx.assetIndex('both');
  for(const s of seasons)for(const [n,r,id,p,,origin] of s.draft){
    assert.ok(origin);
    const entry=db.picks.get(s.league+'/'+ctx.assetKey([s.year,r,origin]));
    assert.equal(entry.n,n);
    assert.equal(entry.id,id);
    assert.equal(entry.p,p);
  }
});
test('a pick can return home and its draft result is distinct from its intervening trades',()=>{
  const html=ctx.assetsView('dynasty','player','pick-2023-1-jeremy');
  assert.match(html,/3 trades · 1 draft selection/);
  assert.match(html,/Bryce Young/);
  assert.doesNotMatch(html,/Redraft draft/);
  const db=ctx.assetIndex('dynasty');
  const deal=db.trades.find(t=>t.id==='873684896168816640');
  const tree=ctx.assetTimeline(db,deal);
  const pick=tree.get('bennyg').find(r=>Array.isArray(r.v));
  assert.equal(pick.event.id,'jaylos');
  assert.equal(pick.children[0].v,'Kyler Murray');
  assert.match(ctx.assetsView('dynasty','tree',deal.id),/Also sent/);
});
test('every branch stays chronological, stops at ownership gaps and never crosses formats',()=>{
  const db=ctx.assetIndex('both');
  for(const t of db.trades){
    const tree=ctx.assetTimeline(db,t);
    for(const [id,roots] of tree){
      const used=new Set([t.id]);
      function check(row,start){
        if(row.event){
          assert.ok(row.event.index>start);
          assert.equal(row.event.league,t.league);
          assert.equal(row.event.from,id);
          if(t.league==='redraft')assert.equal(row.event.year,t.year);
          if(row.repeat)assert.equal(row.children.length,0);
          else {
            assert.ok(!used.has(row.event.t.id));
            used.add(row.event.t.id);
          }
        }
        if(row.draft?.id&&row.draft.id!==id){
          assert.match(row.stop,/Ownership gap/);
          assert.equal(row.children.length,0);
        }
        if(row.stop)assert.equal(row.children.length,0);
        for(const c of row.children)check(c,row.event?.index??start);
      }
      for(const r of roots)check(r,db.trades.indexOf(t));
    }
  }
});
test('grades use the nearest same-position peers and exclude sparse scores',()=>{
  for(const s of seasons){
    const grades=ctx.assetGrades(s);
    for(const r of grades){
      const eligible=grades.filter(p=>p.pos===r.pos&&p.pick!==r.pick&&p.weeks>=4);
      const near=eligible.sort((a,b)=>Math.abs(a.pick-r.pick)-Math.abs(b.pick-r.pick)||a.pick-b.pick).slice(0,5);
      const average=near.reduce((a,b)=>a+b.pts,0)/near.length;
      if(r.weeks<4||near.length<3||!(average>0)){
        assert.equal(r.grade,'—');
        assert.equal(r.delta,null);
      }else{
        assert.equal(r.delta,r.pts-average);
        assert.match(r.grade,/^[ABCDF]$/);
      }
    }
  }
  assert.deepEqual([1.25,1.1,.9,.75,.749,null].map(ctx.assetLetter),['A','B','C','D','F','—']);
});
test('search, selectors, deep links and malformed routes',()=>{
  nodes.axSearch={value:'jAMarR'};
  nodes.axMatches={};
  nodes.axOwner={value:'bennyg'};
  nodes.axYear={value:'2026'};
  nodes.axTrade={value:'873684896168816640'};
  ctx.bindAssets('both');
  nodes.axSearch.oninput();
  assert.match(nodes.axMatches.innerHTML,/Ja&#39;Marr Chase/);
  nodes.axOwner.onchange();
  assert.equal(ctx.location.hash,'assets/both/grades/2026/bennyg');
  nodes.axTrade.onchange();
  assert.equal(ctx.location.hash,'assets/both/tree/873684896168816640');
  for(const f of ['dynasty','redraft','both'])for(const mode of ['grades','tree','player']){
    const html=ctx.assetsView(f,mode);
    assert.doesNotMatch(html,/undefined|NaN|Infinity|<img/);
    assert.doesNotMatch(ctx.assetsView(f,mode,'"><img src=x>','<script>'),/<img|<script>/);
  }
  assert.match(ctx.assetsView('redraft','player','%xx'),/No record/);
});
