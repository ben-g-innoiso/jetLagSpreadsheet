import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(p,'utf8');
const data=Object.fromEntries(['teams','leagueHistory','archive','current','postseason'].map(k=>[k,JSON.parse(read('data/'+k+'.json'))]));
const nodes={};
const ctx=vm.createContext({console,document:{getElementById:k=>nodes[k]}});
for(const k of ['museum','app'])vm.runInContext(read('src/'+k+'.js').split('async function boot(')[0],ctx);
ctx.initialize(data);

test('museum routes stay usable without extra data and reject invalid hash values',()=>{
  const hostile='"><img src=x>';
  for(const f of ['both','dynasty','redraft',hostile])for(const mode of ['yearbook','timeline','names','trivia','cards','posters','trophies','__proto__']){
    const html=ctx.museumView(f,mode,hostile,hostile);
    assert.doesNotMatch(html,/undefined|NaN|Infinity|<img|<script/);
    assert.equal(html.match(/<h1>/g).length,1);
    ctx.bindMuseum(f,mode);
  }
});
test('yearbooks preserve championship evidence, early archive gaps and open standings',()=>{
  for(const s of data.leagueHistory){
    const html=ctx.museumView(s.league,'yearbook',String(s.year));
    const champ=s.results.find(r=>r.place===1);
    if(!champ){
      assert.match(html,/Season in progress/);
      assert.doesNotMatch(html,/Finals MVP|Title game|Champion/);
      continue;
    }
    const final=data.postseason.seasons.find(p=>p.league===s.league&&p.year===s.year)?.winners.find(g=>g.place===1);
    if(final){
      assert.ok(html.includes(final.x.toFixed(2))&&html.includes(final.y.toFixed(2)));
      assert.match(html,/#box\/\w+\/\d+\/\d+\/\w+/);
    }else assert.match(html,/Final score unavailable/);
    assert.ok(html.includes(champ.finalsMVP));
    for(const r of s.results)assert.ok(html.includes('#museum/'+s.league+'/yearbook/'+s.year+'/'+r.teamId));
  }
  assert.match(ctx.museumView('redraft','names','2015','jeremy'),/Jeremy&#39;s Swag Team/);
  assert.match(ctx.museumView('dynasty','timeline'),/repeats · title No. 2/);
});
test('award statistics use official scores, co-winners and both sides of every meeting',()=>{
  for(const f of ['dynasty','redraft','both']){
    const games=vm.runInContext("games.filter(g=>inFormat(g,'"+f+"'))",ctx);
    const [photo,bowl,iron]=ctx.museumAwards(f);
    const counts=new Map();
    for(const {a,b} of games){
      const key=[a,b].sort().join('/');
      counts.set(key,(counts.get(key)||0)+1);
    }
    const max=Math.max(...counts.values());
    assert.equal(iron.label,max+' games');
    assert.equal(iron.winners.length,[...counts.values()].filter(n=>n===max).length);
    assert.equal(photo.label,Math.min(...games.filter(g=>g.x!==g.y).map(g=>Math.abs(g.x-g.y))).toFixed(2)+' pts');
    assert.equal(bowl.label,Math.max(...games.map(g=>g.x+g.y)).toFixed(2)+' pts');
  }
});
test('print and download artwork embeds all geometry and uses real cards and matchups',()=>{
  for(const [mode,z,q] of [['cards','all','bennyg'],['cards','2026','david'],['posters','jeremy','joemass']]){
    const html=ctx.museumView('both',mode,z,q);
    const svg=decodeURIComponent(html.match(/data:image\/svg\+xml;charset=utf-8,([^"]+)"/)[1].replaceAll('&#39;',"'"));
    assert.equal(svg,html.match(/<svg id="mu-art"[\s\S]+?<\/svg>/)[0]);
    assert.doesNotMatch(svg,/href=|<image|NaN|undefined/);
    assert.match(html,/Save PNG/);
    if(z==='all')assert.match(svg,/64–89/);
    if(z==='2026')assert.match(svg,/THROUGH WEEK/);
    if(mode==='posters')assert.match(html,/#compare\/jeremy\/joemass\/both/);
  }
  let clicked=false;
  const canvas={getContext:()=>({drawImage(){}}),toDataURL:()=> 'data:image/png,test'};
  ctx.Image=class{set src(v){this.onload();}};
  ctx.document.createElement=tag=>tag==='canvas'?canvas:{click(){clicked=this.download==='card.png';}};
  nodes['mu-art']={outerHTML:'<svg/>'};nodes['mu-feedback']={};
  ctx.museumDownload({dataset:{file:'card'}});
  assert.ok(clicked);assert.equal(canvas.width,1800);assert.equal(canvas.height,2520);
});
test('trivia protects against repeated guesses, links each answer, scores five and replays',()=>{
  const deck=ctx.museumDeck('both');
  for(const q of deck){
    assert.equal(new Set(q.options).size,4);
    assert.ok(q.options.includes(q.id));
    assert.match(q.url,/^#(draft|museum|playoffs)\//);
  }
  const quiz=nodes['mu-quiz']={};
  ctx.bindMuseum('both','trivia');
  const click=btn=>quiz.onclick({target:{closest:()=>btn}});
  for(const q of deck.slice(0,5)){
    click({dataset:{answer:q.id}});
    click({dataset:{answer:q.id}});
    assert.ok(quiz.innerHTML.includes(q.url));
    if(quiz.innerHTML.includes('Final score'))assert.match(quiz.innerHTML,/5 \/ 5/);
    click({id:'mu-next'});
  }
  assert.match(quiz.innerHTML,/Question 1 of 5/);
});
test('approved rivalry notes stay in their own league and unavailable owners never inherit a card',()=>{
  const community={rivalries:[{league:'redraft',a:'noah',b:'bennyg',title:'An <old> rivalry',story:'<script>bad()</script>'}]};
  ctx.initialize({...data,community});
  try{
    const html=ctx.museumView('redraft','trophies');
    assert.match(html,/An &lt;old&gt; rivalry/);
    assert.match(html,/&lt;script&gt;/);
    assert.doesNotMatch(html,/<script>/);
    assert.doesNotMatch(ctx.museumView('dynasty','trophies'),/An &lt;old&gt; rivalry/);
    const absent=ctx.museumView('dynasty','cards','all','tom');
    assert.match(absent,/No season recorded for Tom/);
    assert.doesNotMatch(absent,/id="mu-art"/);
  }finally{ctx.initialize(data);}
});

test('every registered owner has a distinct, legible palette shared by card editions and posters',()=>{
  const sets=new Set();
  const light=hex=>{
    const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255)
      .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  };
  const contrast=(fg,bg)=>(light(fg)+.05)/(light(bg)+.05);
  const poster=ctx.museumPosterArt('jeremy','joemass','dynasty',[],null);
  assert.deepEqual({...ctx.museumPalette('jeremy')},{field:'#11563b',trim:'#ffd526',ink:'#082e21',shell:'#ffd526'});
  assert.deepEqual({...ctx.museumPalette('joemass')},{field:'#006778',trim:'#d7a22a',ink:'#080a0b',shell:'#000000'});
  for(const {id} of data.teams){
    const {field,trim,ink,shell}=ctx.museumPalette(id);
    assert.ok(vm.runInContext('Object.hasOwn(museumPalettes,'+JSON.stringify(id)+')',ctx),id);
    assert.ok(contrast(trim,ink)>=4.5,id+' card captions');
    assert.ok(contrast('#fff9ed',field)>=4.5,id+' poster name');
    sets.add([field,trim].sort().join('/'));
    const rows=ctx.museumBooks('both').flatMap(s=>s.results.filter(r=>r.teamId===id).map(r=>({...r,year:s.year,league:s.league})));
    if(rows.length){
      const career=ctx.museumCardArt(id,'both','all',rows);
      const single=ctx.museumCardArt(id,rows[0].league,rows[0].year,[rows[0]]);
      for(const color of [field,trim,ink,shell]){
        assert.ok(career.includes(color)&&single.includes(color),id+' editions');
        if(id==='jeremy'||id==='joemass')assert.ok(poster.includes(color),id+' poster');
      }
    }
  }
  assert.equal(sets.size,data.teams.length);
});
