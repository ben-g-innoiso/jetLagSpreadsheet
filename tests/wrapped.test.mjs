import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','archive','current','postseason','boxes'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const nodes={};
const ctx=vm.createContext({console,location:{},document:{getElementById:k=>nodes[k]}});
for(const k of ['museum','weekly','wrapped','app'])vm.runInContext(read('src/'+k+'.js').split('async function boot(')[0],ctx);
ctx.initialize(data);
const cards=(...params)=>ctx.wrDeck(ctx.wrState(...params));
const chapter=(key,...params)=>cards(...params).find(c=>c.key===key);

test('archive and live owners have standalone SVG cards',()=>{
  for(const s of [...data.leagueHistory,...data.current.seasons]){
    for(const row of s.results||s.standings){
      const id=row.teamId||row.id;
      const state=ctx.wrState(s.league,s.year,id);
      const deck=ctx.wrDeck(state);
      assert.ok(deck.length>=3);
      assert.equal(deck[0].value,[row.wins??row.w,row.losses??row.l,...(row.t?[row.t]:[])].join('–'));
      assert.equal(deck.at(-1).value,'#'+(row.place||row.rank));
      assert.equal(new Set(deck.map(c=>c.key)).size,deck.length);
      for(const [i,c] of deck.entries()){
        const page=ctx.wrPage(state,deck,i);
        assert.doesNotMatch(page.art+page.body,/undefined|NaN|Infinity|<script|<img/);
        assert.doesNotMatch(page.art,/href=|<image|foreignObject/);
        assert.match(page.art,/width="1080" height="1350"/);
        assert.ok(page.art.includes(ctx.museumPalette(id).trim));
        assert.ok(page.art.includes(state.who.toUpperCase()));
        if(!row.place)assert.match(page.art,/THROUGH WEEK/);
      }
    }
  }
});
test('official scores, both sides and starts are separate from season totals',()=>{
  for(const s of data.archive){
    for(const [week,id,raw,official] of s.adjustments||[]){
      const g=ctx.wrState(s.league,s.year,id).weeks.find(v=>v.week===week);
      assert.equal(g.us,official);
      assert.equal(ctx.wrState(s.league,s.year,g.other).weeks.find(v=>v.week===week).them,official);
      assert.notEqual(official,raw);
    }
  }
  assert.match(ctx.wrappedView('redraft',2023,'noah'),/differs from the weekly scores/);
  const id='bennyg',totals=new Map();
  for(const s of data.boxes.seasons.filter(s=>s.year===2025)){
    for(const w of s.weeks.slice(0,14))for(const [p,x] of w[id].slice(0,s.slots.length)){
      if(p!=='0')totals.set(p,(totals.get(p)||0)+Math.round(x*100));
    }
  }
  const [p,cents]=[...totals].sort((a,b)=>b[1]-a[1])[0];
  const mvp=chapter('mvp','both',2025,id);
  assert.equal(mvp.lines[0],data.boxes.players[p][0]);
  assert.equal(mvp.value,(cents/100).toFixed(2));
});
test('snapshot and archive coverage, bracket overrides and unknown inputs',()=>{
  assert.equal(chapter('dynasty','both',2026,'chris').lines[0],'Title bracket');
  assert.equal(chapter('redraft','both',2026,'bennyg').lines[0],'Toilet bowl');
  assert.equal(chapter('dynasty','dynasty',2026,'connor').lines[0],'Toilet bowl');
  assert.match(ctx.wrappedView('both',2022,'bennyg'),/Only season totals are available for Redraft/);
  assert.equal(cards('redraft',2015,'jeremy').length,3);
  assert.match(ctx.wrappedView('dynasty',2026,'tom'),/No season recorded for Tom/);
  assert.match(ctx.wrappedView('both',2026,'tom'),/Redraft/);
  for(const v of [undefined,'__proto__','"><script>bad()</script>','constructor']){
    const html=ctx.wrappedView(v,v,v,v);
    assert.equal(html.match(/<h1>/g).length,1);
    assert.doesNotMatch(html,/undefined|NaN|Infinity|<script|<img|__proto__/);
    ctx.bindWrapped(v,v,v,v);
  }
  ctx.initialize({...data,boxes:null,postseason:null});
  try{
    assert.equal(chapter('mvp','both',2026,'bennyg'),undefined);
    assert.doesNotMatch(ctx.wrappedView('dynasty',2026,'chris','dynasty'),/Title bracket|Toilet bowl/);
  }finally{ctx.initialize(data);}
});
test('SVG matches the active chapter, controls cycle and PNG uses the Weekly dialog',()=>{
  const html=ctx.wrappedView('both',2025,'bennyg','edge');
  const svg=decodeURIComponent(html.match(/data:image\/svg\+xml;charset=utf-8,([^"]+)"/)[1].replaceAll('&#39;',"'"));
  assert.equal(svg,html.match(/<svg id="wr-art"[\s\S]+?<\/svg>/)[0]);
  assert.match(svg,/PHOTO FINISH|DEAD HEAT/);
  for(const key of ['show','proof','copy','note','svg','png','back','next','art'])nodes['wr-'+key]={};
  nodes['wr-show'].querySelectorAll=()=>[];
  nodes['wr-png'].dataset={};
  nodes['wr-art'].getAttribute=()=> 'Benny G';
  let dialog;
  const canvas={getContext:()=>({drawImage(){}}),toDataURL:()=> 'data:image/png,test'};
  ctx.Image=class{set src(v){this.onload();}};
  ctx.document.createElement=()=>canvas;
  ctx.wkOpenCard=(...args)=>{dialog=args;};
  ctx.bindWrapped('both','2025','bennyg','edge');
  nodes['wr-next'].onclick();
  assert.match(nodes['wr-svg'].download,/-rival.svg$/);
  nodes['wr-back'].onclick();
  assert.equal(nodes['wr-proof'].innerHTML,svg);
  nodes['wr-png'].onclick();
  assert.equal(canvas.width,1080);
  assert.equal(canvas.height,1350);
  assert.deepEqual(dialog,['data:image/png,test','Jet-Lag-Wrapped-2025-bennyg-both-edge.png','Benny G']);
});
