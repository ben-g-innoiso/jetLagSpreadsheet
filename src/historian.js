'use strict';

// Search a local index of answerable questions and player records.
const askCache=new WeakMap();
function askIndex(f,id){
  const cache=askCache.get(snapshots)||new Map();
  askCache.set(snapshots,cache);
  const key=f+'/'+id;
  if(cache.has(key))return cache.get(key);
  const list=[];
  function add(key,title,answer,link,label,terms=''){
    list.push({key,title,answer,link,label,terms});
  }
  const all=id==='all',who=all?'the league':name(id);
  const titles=museumTitles(f);
  const counts=teams.map(t=>({id:t.id,n:titles.filter(v=>v.id===t.id).length})).sort((a,b)=>b.n-a.n);
  if(all&&counts[0]?.n){
    add('rings','Who has the most championships?',counts.filter(t=>t.n===counts[0].n).map(t=>name(t.id)).join(', ')+' · '+counts[0].n+(counts[1]?.n===counts[0].n?' titles each.':' titles.'),
      '#museum/'+f+'/room','Trophy room','titles winners rings champions');
  }else if(!all){
    const wins=titles.filter(t=>t.id===id);
    add('rings','How many championships has '+who+' won?',wins.length?'Titles in '+wins.map(t=>season(t.s)).join(', ')+'.':'No confirmed title in this view.',
      '#team/'+id+'/'+f,'Trophy cabinet','titles winners rings champions');
  }
  const gamesFor=games.filter(g=>inFormat(g,f)&&(all||g.a===id||g.b===id));
  const sides=gamesFor.flatMap(g=>[g,{...g,a:g.b,b:g.a,x:g.y,y:g.x}]).filter(g=>all||g.a===id);
  const scope=all?'':' for '+who;
  function highlight(key,prompt,rank,terms){
    const g=sides.slice().sort((a,b)=>rank(b)-rank(a))[0];
    if(g)add(key,prompt+scope+'?',season(g)+' · Week '+g.week+' · '+name(g.a)+' '+fixed(g.x)+' vs. '+name(g.b)+' '+fixed(g.y)+'.',
      wkBox(g),'Regular-season box score',terms);
  }
  highlight('high','What was the highest score',g=>g.x,'record points biggest best game');
  highlight('close','What was the closest game',g=>-Math.abs(Math.round(g.x*100)-Math.round(g.y*100)),'margin nailbiter tie');
  highlight('loss','What was the biggest loss',g=>g.y-g.x,'margin blowout worst game');
  if(!all&&sides.length){
    const rivals=[...new Set(sides.map(g=>g.b))].map(k=>({id:k,n:sides.filter(g=>g.b===k&&g.y>g.x).length})).sort((a,b)=>b.n-a.n);
    if(rivals[0].n)add('nemesis','Who has beaten '+who+' most often?',rivals.filter(t=>t.n===rivals[0].n).map(t=>name(t.id)).join(', ')+' · '+rivals[0].n+' regular-season wins against '+who+'.',
      '#compare/'+id+'/'+rivals[0].id+'/'+f,'Head to head','rivalry opponent losses');
  }
  const trades=tradeRecords(f,'all').rows.filter(r=>all||Object.hasOwn(r.t.got,id));
  const graded=trades.flatMap(r=>r.sides.filter(v=>(all||v.id===id)&&Number.isFinite(v.margin)).map(v=>({v,r})));
  for(const [key,sign] of [['worst',1],['best',-1]]){
    const result=graded.sort((a,b)=>sign*(a.v.margin-b.v.margin))[0];
    if(!result)continue;
    const {r,v}=result;
    add(key,'Which trade was '+key+scope+' by starter points?',day(r.t.date)+' · '+name(v.id)+' received '+v.items.map(a=>esc(assetLabel(a.v))).join(', ')+'. '+name(v.id)+'’s side '+(v.margin===0?'tied on starter points.':(v.margin>0?'led':'trailed')+' by '+fixed(Math.abs(v.margin)/100)+' starter points.'),
      '#verdicts/'+r.t.league+'/all/'+v.id+'/'+r.t.id,'Trade breakdown','trades deals won losses');
  }
  const priced=trades.filter(r=>r.market?.then&&r.market?.now),flips=priced.filter(r=>r.market.flip);
  if(priced.length)add('flips','Which Dynasty trades changed winners'+scope+'?',
    flips.length+' of '+priced.length+' deals with both sets of prices flipped.'+(all?'':' '+flips.filter(r=>r.market.now.winner===id).length+' swung in favor of '+who+'.'),
    '#verdicts/dynasty/all/'+id+'/flips','See changed winners','flipped deals market then now');
  const picks=snapshots.filter(s=>inFormat(s,f)).flatMap(s=>s.draft.filter(d=>all||d[2]===id).map(d=>({s,d})));
  if(!all&&f!=='redraft'){
    const outgoing=trades.filter(r=>r.t.league==='dynasty'&&r.sides.length===2)
      .flatMap(r=>r.sides.filter(v=>v.id!==id).flatMap(v=>v.items.filter(a=>Array.isArray(a.v)).map(a=>({r,a}))));
    if(outgoing.length){
      const resolved=outgoing.filter(v=>v.a.draft);
      const links=outgoing.map(({r,a})=>[day(r.t.date),assetLink(a.v,'dynasty'),
        a.draft?'<a href="#'+dvPath(a.draft,a.draft.id,'career',a.draft.n)+'">'+esc(a.draft.p)+'</a>':a.v[0]>year?'Future pick':'Unresolved',tradeTreeLink(r.t)]);
      add('sent','What happened to the picks '+who+' traded away?',
        resolved.length+' of '+outgoing.length+' pick transfers have a verified selection. Picks follow the original slot through later trades.',
        '#verdicts/dynasty/all/'+id,'Dynasty trade record','sold trades away sent pick history');
      list.at(-1).details='<div class="jl-transfers">'+table(['Trade date','Original pick','Selection','Return'],links.map(cells=>tr(...cells)))+'</div>';
    }
  }
  const reports=new Map();
  const firstRound=picks.filter(({d})=>d[1]===1).flatMap(({s,d})=>{
    if(!reports.has(s))reports.set(s,draftReport(s));
    const p=reports.get(s)?.rows.find(a=>a.pick===d[0]);
    return p?.grade==='F'?[{s,p}]:[];
  });
  if(firstRound.length){
    const leaders=teams.map(t=>({id:t.id,picks:firstRound.filter(v=>v.p.owner===t.id)})).sort((a,b)=>b.picks.length-a.picks.length);
    const top=leaders.filter(r=>r.picks.length===leaders[0].picks.length),{s,p}=top[0].picks[0];
    add('busts',all?'Who has the most first-round F grades?':'Which first-round picks earned an F for '+who+'?',
      top.map(t=>name(t.id)+' · '+t.picks.length+' ('+t.picks.map(v=>esc(v.p.player)).join(', ')+')').join(' · '),
      '#'+dvPath(s,p.owner,'career',p.pick),'Review '+esc(p.player)+'’s grade','draft busts worst picks');
  }
  for(const {s,d:[n,round,k,player,pos]} of picks){
    add('pick-'+s.league+'-'+s.year+'-'+n,esc(player)+' · '+season(s),
      name(k)+' took '+esc(player)+' ('+esc(pos)+') in round '+round+' at #'+n+' overall.',
      '#'+dvPath(s,k,'career',n),'Pick breakdown',name(k)+' draft player picks');
  }
  cache.set(key,list);
  return list;
}
function askSearch(f){
  return `<div class="jl-ask box"><label for="jl-query">Ask Jet Lag</label>
    <input id="jl-query" type="search" autocomplete="off" placeholder="Search questions or drafted players">
    <a href="#museum/${f}/ask">Browse archive →</a>
    <div id="jl-hits" aria-live="polite"></div></div>`;
}
function askView(f,z,q){
  const ids=new Set(active.filter(t=>f==='both'||t[f+'Active']).map(t=>t.id));
  const id=ids.has(z)?z:'all',list=askIndex(f,id),choice=list.find(r=>r.key===q);
  const link=a=>'#museum/'+f+'/ask/'+id+'/'+a.key;
  return `<div class="mu-controls">${choose('History for','ask-owner',[['all','All managers'],...museumOptions(ids)],id)}
    <span class="fine">Search saved questions and draft picks. Weekly records start in 2022 for Dynasty and 2023 for Redraft.</span></div>
    ${askSearch(f)}
    ${choice?`<article class="box jl-note">${kicker('From the archive')}<h2>${choice.title}</h2><p>${choice.answer}</p>${choice.details||''}
      ${museumLinks([[choice.link,choice.label]])}</article>`:''}
    ${section('League questions')}
    <div class="jl-questions">${list.filter(r=>!r.key.startsWith('pick-')).map(a=>`<a class="box" href="${link(a)}">${a.title} →</a>`).join('')}</div>`;
}
function askMatches(list,query){
  const words=v=>v.toLowerCase().replaceAll('&#39;',"'").replace(/\bdrafted\b/g,'draft').replace(/[^a-z0-9 ]/g,'').split(/ +/).filter(w=>w.length>1&&!['who','has','had','how','my','what','the','did','was','of','for','in','which','and'].includes(w));
  const tokens=words(query);
  return tokens.length?list.filter(r=>{
    const text=words(r.title+' '+r.terms).join(' ');
    return tokens.every(w=>text.includes(w));
  }).slice(0,8):[];
}
function bindAsk(f){
  const filter=$('ask-owner'),input=$('jl-query'),results=$('jl-hits');
  if(!input||!results)return;
  const path='#museum/'+f+'/ask/';
  if(filter)filter.onchange=()=>{location.hash=path+filter.value;};
  const id=filter?.value||'all';
  let index;
  input.oninput=()=>{
    if(!input.value.trim()){results.innerHTML='';return;}
    index??=askIndex(f,id);
    const found=askMatches(index,input.value);
    results.innerHTML=(id==='all'?'':'<small>Showing '+name(id)+'’s history · <a href="'+path+'all">All managers</a></small>')+
      (found.length?found.map(r=>`<a href="${path+id+'/'+r.key}">${r.title} →</a>`).join(''):'<small>No matches. Try a surname, “trades” or “championships”.</small>');
  };
  input.onkeydown=e=>{
    if(e.key==='Enter')results.querySelector('a:not(small a)')?.click();
    if(e.key==='Escape'){input.value='';input.oninput();}
  };
}

function wkArchive({f,y,w,last,selected}){
  const leagues=selected.map(s=>s.league);
  const prior=snapshots.filter(s=>s.year<y&&leagues.includes(s.league))
    .flatMap(s=>wkGames(s,w)).filter(g=>g.side!=='consolation'&&Number.isFinite(g.margin))
    .sort((a,b)=>Math.round(a.margin*100)-Math.round(b.margin*100));
  const g=prior[0],stories=[];
  if(g)stories.push(museumMoment(season(g)+' · Week '+w,
    g.x===g.y?'A dead heat':name(g.a)+' by '+fixed(g.margin),
    name(g.a)+' '+fixed(g.x)+' · '+name(g.b)+' '+fixed(g.y)+' · '+wkKind(g),wkBox(g),'Replay the game'));
  // The market is a current snapshot. Never insert hindsight into an archived issue.
  if(y===year&&w===last&&leagues.includes('dynasty')){
    const flips=tradeRecords('dynasty','all').rows.filter(r=>r.market?.flip&&r.t.year<y);
    const r=flips.length?flips[(y*17+w)%flips.length]:null;
    if(r)stories.push(`<div class="mu-moment">${kicker('Trade rewind · '+day(r.t.date))}<h3>Which side would you take?</h3>
      ${r.sides.map(a=>`<p><b>${name(a.id)}</b> received ${a.items.map(p=>esc(assetLabel(p.v))).join(', ')}</p>`).join('')}
      <details><summary>Reveal the winner</summary>
        <p>The market favored ${name(r.market.then.winner)} then. ${name(r.market.now.winner)} leads as of ${day(market.latest.asOf)}.</p>
        ${r.sides.flatMap(a=>a.items.filter(p=>p.draft).map(p=>'<p>'+esc(assetLabel(p.v))+' became '+esc(p.draft.p)+'.</p>')).join('')}
        <a href="#verdicts/dynasty/all/all/${r.t.id}">See prices and starter points →</a></details></div>`);
  }
  return stories.length?section('This week in league history','museum/'+f+'/room','Trophy room →')+
    '<div class="box mu-moments">'+stories.join('')+'</div>':'';
}
