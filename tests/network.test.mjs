import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=path=>readFileSync(path,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','archive','current','postseason','lineups'].map(k=>[k,JSON.parse(read(`data/${k}.json`))]));
const nodes={nwYear:{},nwOwner:{}};
const ctx=vm.createContext({location:{},document:{getElementById:id=>nodes[id]}});
for(const file of ['network','assets','app']){
  vm.runInContext(read(`src/${file}.js`).split('async function boot(')[0],ctx);
}
ctx.initialize(data);

test('network counts unique transactions in either direction and handles multi-owner trades',()=>{
  const m=ctx.networkModel([{got:{a:[],b:[]}},{got:{b:[],a:[]}},{got:{c:[],b:[],a:[]}}]);
  assert.equal(m.nodes.length,3);
  assert.equal(m.links.length,3);
  assert.equal(m.links[0].key,'a~b');
  assert.equal(m.links[0].items.length,3);
  assert.equal(m.nodes.find(t=>t.id==='a').n,3);
});

test('all trade partner links resolve to exactly their own deals, with no cross-season leakage',()=>{
  const seasons=[...data.current.seasons,...data.archive];
  for(const f of ['dynasty','redraft','both']){
    const allowed=seasons.filter(s=>f==='both'||s.league===f);
    for(const y of new Set(['all',...allowed.map(s=>s.year)])){
      const view=ctx.networkView(f,y,'all'),state=ctx.networkState(f,y,'all');
      assert.doesNotMatch(view,/undefined|NaN|Infinity/);
      const expected=allowed.filter(s=>y==='all'||s.year===y).flatMap(s=>s.trades);
      assert.deepEqual(new Set(state.list.map(t=>t.id)),new Set(expected.map(t=>t.id)));
      assert.equal((view.match(/class="nw-node /g)??[]).length,state.nodes.length);
      for(const node of state.nodes){
        assert.equal(node.n,expected.filter(t=>t.got[node.id]).length);
        assert.equal(ctx.networkState(f,y,node.id).filtered.length,node.n);
      }
      for(const l of state.links){
        assert.ok(view.includes(`#network/${f}/${y}/${l.key}`));
        const pair=ctx.networkState(f,y,l.b+'~'+l.a);
        assert.deepEqual(pair.filtered.map(t=>t.id),l.items.map(t=>t.id));
        assert.ok(pair.filtered.every(t=>t.got[l.a]&&t.got[l.b]));
      }
    }
  }
});

test('pair view includes asset drilldowns, correct comparison links and safe URL fallbacks',()=>{
  const state=ctx.networkState('both','all','all');
  const top=state.links[0];
  const html=ctx.networkView('both','all',top.key);
  assert.ok(html.includes(`#compare/${top.a}/${top.b}/both`));
  assert.ok(html.includes(`/tree/${top.items[0].id}`));
  assert.doesNotMatch(ctx.networkView('both','<img>','<img>~<img>'),/<img>/);
  ctx.bindNetwork('both','all',top.key);
  nodes.nwYear.value='2025';
  nodes.nwYear.onchange();
  assert.equal(ctx.location.hash,'network/both/2025/'+top.key);
  nodes.nwOwner.value='bennyg';
  nodes.nwOwner.onchange();
  assert.equal(ctx.location.hash,'network/both/all/bennyg');
});
