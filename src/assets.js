'use strict';

// Use the original seat, never an inverse ranking or the final drafter.
function assetKey(v){
  if(Array.isArray(v))return 'pick-'+v.join('-');
  return v==='Brian Thomas Jr.'?'Brian Thomas':v;
}
function assetLabel(v){
  return Array.isArray(v)?`${v[0]} R${v[1]} (${owners[v[2]]?.owner||v[2]})`:v;
}
function assetLink(v,f){
  return `<a class="ax-link" href="#assets/${f}/player/${esc(encodeURIComponent(assetKey(v)))}">${esc(assetLabel(v))}</a>`;
}
function tradeTreeLink(t){
  return `<a class="ax-tree-link" href="#assets/${t.league}/tree/${encodeURIComponent(t.id)}">Trade tree ›</a>`;
}
function assetIndex(f){
  const events=new Map(),values=new Map(),picks=new Map();
  const log=(v,event)=>{
    const k=assetKey(v);
    values.set(k,v);
    if(!events.has(k))events.set(k,[]);
    events.get(k).push(event);
  };
  for(const s of snapshots.filter(s=>inFormat(s,f))){
    for(const [n,r,id,p,pos,origin] of s.draft){
      const slot=origin?[s.year,r,origin]:null;
      const draft={league:s.league,year:s.year,n,r,id,p,pos,slot};
      log(p,draft);
      if(slot){
        const key=s.league+'/'+assetKey(slot);
        picks.set(key,picks.has(key)?null:draft);
        log(slot,draft);
      }
    }
  }
  // Sleeper transaction IDs are time ordered and larger than JS safe integers.
  const trades=deals.filter(t=>inFormat(t,f)).sort((a,b)=>
    a.date.localeCompare(b.date)||a.id.length-b.id.length||a.id.localeCompare(b.id));
  for(const [index,t] of trades.entries()){
    const parties=Object.keys(t.got);
    for(const [id,list] of Object.entries(t.got))for(const v of list){
      const from=parties.length===2?parties.find(k=>k!==id):null;
      log(v,{t,index,id,from,league:t.league,year:t.year});
    }
  }
  return {events,values,picks,trades};
}
function assetTimeline(db,deal){
  const people=new Map();
  for(const [recipient,list] of Object.entries(deal.got)){
    // Expand each return once even if two branches converge in a package.
    const seen=new Set([deal.id]);
    function next(v,source,earliest){
      const row={v,children:[]};
      const event=db.events.get(assetKey(v))?.find(e=>e.t&&e.index>source&&
        e.year>=earliest&&e.league===deal.league&&(deal.league==='dynasty'||e.year===deal.year));
      if(event){
        if(event.from!==recipient)return {...row,stop:'Ownership gap before the next trade'};
        if(seen.has(event.t.id))return {...row,event,repeat:true};
        seen.add(event.t.id);
        return {...row,event,children:event.t.got[recipient].map(a=>next(a,event.index,event.year))};
      }
      if(Array.isArray(v)){
        const draft=db.picks.get(deal.league+'/'+assetKey(v));
        if(!draft)return {...row,stop:v[0]>year?'Future pick':'No verified selection'};
        if(draft.id!==recipient)return {...row,draft,stop:'Ownership gap before the draft'};
        return {...row,draft,children:[next(draft.p,source,draft.year)]};
      }
      return {...row,stop:'No later trade recorded'};
    }
    people.set(recipient,list.map(v=>next(v,db.trades.indexOf(deal),deal.year)));
  }
  return people;
}
function assetTreeView(f,db,param){
  if(!db.trades.length)return empty('No recorded trades in this league.');
  const deal=param?db.trades.find(t=>t.id===param):db.trades.find(t=>t.id==='873684896168816640')||db.trades.at(-1);

  const label=t=>`${day(t.date)} · ${Object.keys(t.got).map(a=>owners[a]?.owner||a).join(' & ')} · ${labels[t.league]}`;
  const choices=db.trades.slice().reverse().map(t=>[t.id,label(t)]);
  if(!deal)return empty('This trade is unavailable in the selected format.')+choose('Select a trade','axTrade',[['','Choose a trade'],...choices],'');
  const branches=assetTimeline(db,deal);
  const branch=({v,event,draft,children,stop,repeat},depth)=>{
    const other=event?.t.got[event.id].filter(x=>assetKey(x)!==assetKey(v))||[];
    const info=event?`<small>${day(event.t.date)} · To ${name(event.id)}${repeat?' · Same package':''}</small>
      ${other.length&&!repeat?`<small>Also sent ${other.map(x=>assetLink(x,deal.league)).join(', ')}</small>`:''}
      ${tradeTreeLink(event.t)}`:draft?`<small><a href="#assets/${draft.league}/grades/${draft.year}/${draft.id}/career/${draft.n}">Drafted #${draft.n} by ${name(draft.id)}</a>${stop?' · '+assetLink(draft.p,deal.league):''}</small>`:'';
    return `<li><div class="ax-node">${assetLink(v,deal.league)}${info}${stop?`<small>${stop}</small>`:''}</div>`+
      (children.length?`<details${depth<2?' open':''}><summary>${draft?'Selection':`Return · ${children.length}`}</summary>
        <ul>${children.map(c=>branch(c,depth+1)).join('')}</ul></details>`:'')+'</li>';
  };
  return `<div class="ax-choice">${choose('Select a trade','axTrade',choices,deal.id)}</div>
    <div class="ax-hero">${kicker(season(deal)+' · '+day(deal.date))}
    <h2>${[...branches.keys()].map(name).join(' <span>↔</span> ')}</h2>
    <p>Follow what each owner received. Open a return to see the whole package, including any other assets they sent.</p></div>
    <div class="split ax-tree">${[...branches].map(([id,roots])=>`<section class="box">
      <h3>${owner(id,deal.league)} received</h3>
      <ul>${roots.map(r=>branch(r,0)).join('')}</ul></section>`).join('')}</div>
    <p class="fine">A branch ends at the last recorded trade, a missing transfer or an unverified pick. Waivers and drops are excluded. Redraft stops at season end. Draft outcomes use original Sleeper slots.</p>
    <div class="line"><a href="#verdicts/${deal.league}/all/all/${deal.id}">Score this deal ›</a><a href="#trades/${f}">All trades ›</a><a href="#network/${f}/${deal.year}">Trade partners ›</a></div>`;
}
function assetScores(s){
  if(typeof lineups==='undefined')return {};
  return lineups?.seasons?.find(d=>s.league===d.league&&s.year===d.year)?.players||{};
}
function assetLetter(ratio){
  if(!Number.isFinite(ratio))return '—';
  return ratio>=1.25?'A':ratio>=1.10?'B':ratio>=.90?'C':ratio>=.75?'D':'F';
}
function assetGrades(s){
  const scores=assetScores(s);
  const rows=s.draft.map(([pick,round,owner,player,pos,origin])=>{
    const recorded=(scores[player]||[]).filter(Number.isFinite);
    return {pick,round,owner,player,pos,origin,weeks:recorded.length,pts:Math.round(sum(recorded,x=>x)*100)/100};
  });
  return rows.map(p=>{
    const peers=rows.filter(a=>a.pos===p.pos&&a.pick!==p.pick&&a.weeks>=4).sort((a,b)=>
      Math.abs(a.pick-p.pick)-Math.abs(b.pick-p.pick)||a.pick-b.pick).slice(0,5);
    const avg=p.weeks>=4&&peers.length>=3?sum(peers,a=>a.pts)/peers.length:0;
    const delta=avg>0?p.pts-avg:null;
    return {...p,avg,delta,grade:assetLetter(avg>0?p.pts/avg:null),peers};
  });
}

function assetClassView(s,id,selected){
  const rows=assetGrades(s);
  const byOwner=[...new Set(rows.map(p=>p.owner))].map(a=>{
    const list=rows.filter(p=>p.owner===a);
    const graded=list.filter(p=>p.delta!==null);
    const total=sum(graded,p=>p.pts),baseline=sum(graded,p=>p.avg);
    return {a,count:list.length,n:graded.length,delta:total-baseline,grade:assetLetter(baseline?total/baseline:null)};
  }).sort((a,b)=>!!b.n-!!a.n||b.delta-a.delta);
  const url=`#assets/${s.league}/grades/${s.year}`;
  const ownersList=byOwner.map(o=>`<a href="${url}/${o.a===id?'all':o.a}/original"${o.a===id?' aria-current="true"':''}>
    <b class="ax-grade ax-${o.grade}">${o.grade}</b>
    <div><b>${name(o.a)}</b><small>${o.n}/${o.count} graded</small></div>
    <b>${o.n?signed(o.delta):'—'}</b></a>`).join('');
  const list=rows.filter(p=>id==='all'||p.owner===id);
  const body=list.map(p=>`<details class="ax-pick"${p.pick===selected?' open':''}>
    <summary><b class="ax-grade ax-${p.grade}">${p.grade}</b><div><b>${esc(p.player)}</b><small>#${p.pick} · ${esc(p.pos)} · ${name(p.owner)}</small></div>
      <div><b>${p.delta===null?'—':signed(p.delta)}</b><small>${p.weeks} wk</small></div></summary>
    <div class="ax-detail">
      ${p.weeks?`${fixed(p.pts)} recorded points`:'No recorded points'}
      ${p.delta===null?' · Insufficient comparison data':` · ${fixed(p.avg)} peer average`}
      <small><a href="${url}/${p.owner}/career/${p.pick}">Pick breakdown ›</a> · ${assetLink(p.player,s.league)}${p.origin?' · '+assetLink([s.year,p.round,p.origin],s.league):''}</small>
      ${p.delta===null?'':'<ul>'+p.peers.map(a=>`<li>#${a.pick} ${assetLink(a.player,s.league)} · ${fixed(a.pts)} pts in ${a.weeks} weeks</li>`).join('')+'</ul>'}
    </div></details>`).join('');
  return section(season(s),`draft/${s.league}/${s.year}`,'Draft board ›')+
    `<div class="ax-classes"><section class="box ax-owners"><h3>Class returns</h3>${ownersList}</section>
      <section class="box"><h3>${id==='all'?'All selections':`${name(id)} <a class="ax-tree-link" href="${url}/all/original">All selections ›</a>`}</h3>${body||empty('No picks by this owner.')}</section></div>`;
}
function assetDraftView(f,param,extra,scope,selected){
  const years=yearOptions(f), y=years.find(([k])=>k===Number(param))?.[0]||years[0]?.[0];
  const id=active.some(a=>a.id===extra)?extra:'all';
  const mode=scope==='original'||scope==='first'&&f!=='redraft'?scope:'career';
  const choices=f==='redraft'?[['career','Season value'],['original','Original']]:
    [['career','To date'],['first','Year 1'],['original','Original']];
  const tabs=choices.map(([k,label])=>`<a href="#assets/${f}/grades/${y}/${id}/${k}${selected?'/'+selected:''}"${k===mode?' aria-current="true"':''}>${label}</a>`).join('');
  const drafts=snapshots.filter(s=>inFormat(s,f)&&s.year===y);
  const switcher=`<div class="tabs dv-tabs">${tabs}</div>`;
  if(selected&&mode!=='original'){
    return `<div class="dv-full">${title(season(drafts[0])+' · Pick #'+selected,'Draft grades')}${switcher}
      ${draftValueView(drafts[0],id,mode,selected)}${draftRules()}</div>`;
  }
  const controls=`<div class="dv-controls"><div class="ax-two">${choose('Draft year','axYear',years,y)}${choose('Owner','axOwner',ownerChoices(true),id)}</div>
    ${switcher}</div>`;
  if(mode!=='original'){
    const note=mode==='first'||f==='redraft'?'Draft season only.':'Dynasty includes later seasons.';
    return controls+`<p class="dv-note">We compare points above the weekly median starter with 12 nearby picks. ${note}</p>`+
      draftRules()+drafts.map(s=>draftValueView(s,id,mode)).join('');
  }
  return controls+`
    <p class="strip">Scores show draft-season points above or below similar picks. Choose an owner to filter, then open a pick to check the comparison.</p>
    <details class="box ax-method"><summary>How grades work</summary>
    <p>Compare each player’s recorded regular-season points with the average of the five closest picks at the same position in that draft. Earlier picks break distance ties. We require at least four recorded weeks per player, three peers and a positive average.</p>
    <p>Class totals use graded picks only. Divide total points by total peer expectations. A starts at 125%, B at 110%, C at 90% and D at 75%. Below 75% earns an F. A dash means there is too little data.</p>
    <p>Points include recorded bench weeks and follow the player after trades. Missing weeks can depress totals. Dynasty grades cover only that draft season and exclude future value.</p></details>`+
    drafts.map(s=>assetClassView(s,id,selected)).join('');
}
function assetHistory(f,db,param){
  let key;
  try{key=decodeURIComponent(param||'');}catch{key='';}
  const searchBox=`<label>Find a player or pick<input id="axSearch" type="search" placeholder="Player name or 2025 R2" autocomplete="off"></label>
      <div id="axMatches" aria-live="polite"></div>`;
  if(param&&!db.events.has(key))return searchBox+empty('No record in the selected format. Search for another player or pick.');
  if(!db.events.has(key))key=db.events.has('Justin Fields')?'Justin Fields':db.values.keys().next().value;
  if(!key)return empty('No player records in this league.');
  const item=db.values.get(key),pick=Array.isArray(item);
  const list=db.events.get(key).slice().sort((a,b)=>b.year-a.year||(b.index??-1)-(a.index??-1));
  const draftRows=list.filter(e=>!e.t), count=list.length-draftRows.length;
  const history=e=>{
    const h=e.t?`${day(e.t.date)} · ${labels[e.league]}`:season(e)+' draft';
    if(e.t)return `<li>${kicker(h)}<h3>${e.from?owner(e.from,e.league)+' → ':''}${owner(e.id,e.league)}</h3>${tradeTreeLink(e.t)}</li>`;
    return `<li>${kicker(h)}<h3>#${e.n} · ${owner(e.id,e.league)} selected ${pick?assetLink(e.p,e.league):esc(e.p)}</h3>
      ${!pick&&e.slot?`<small>Original pick · ${assetLink(e.slot,e.league)}</small>`:''}
      <a href="#assets/${e.league}/grades/${e.year}/${e.id}/career/${e.n}">Pick breakdown ›</a></li>`;
  };
  const scored=pick?'':snapshots.filter(s=>inFormat(s,f)).map(s=>{
    const p=s.draft.find(a=>assetKey(a[3])===key);
    const stats=p&&assetScores(s)[p[3]],values=stats?.filter(Number.isFinite);
    if(!values?.length)return '';
    const peak=Math.max(1,...values),pts=sum(values,x=>x);
    return `<section class="box ax-production">${kicker(season(s)+' · '+values.length+' weeks scored')}
      <h3>${fixed(pts)} pts · ${fixed(pts/values.length)} per week</h3>
      <div class="ax-chart">${stats.map((x,i)=>`<div title="W${i+1} · ${Number.isFinite(x)?fixed(x):'Missing'}">
      <small>${Number.isFinite(x)?Math.round(x):'–'}</small><i style="height:${Number.isFinite(x)?Math.max(2,x*68/peak):0}px"></i>
      <small>${i+1}</small></div>`).join('')}</div>
      <small>Week · Recorded points, rounded. A dash means no score on file.</small></section>`;
  }).join('');
  const players=pick?[]:Object.keys(boxes?.players||{}).filter(id=>assetKey(playerName(id))===key);
  return `<div class="ax-history"><section>
    ${searchBox}
    <div class="ax-hero">${kicker(pick?'Original draft slot':'Player history')}
    <h2>${esc(assetLabel(item))}</h2><p>${count} trade${count===1?'':'s'} · ${draftRows.length} draft selection${draftRows.length===1?'':'s'}</p></div>
    ${players.length===1?`<a class="history-link" href="#players/${f}/${players[0]}">Player game log →</a>`:''}${scored}</section>
    <section class="box ax-events"><h3>Drafts and trades</h3>
      <ol>${list.map(history).join('')}</ol>
      <p class="fine">Grouped by season. Only completed trades and draft selections appear here. A waiver move may interrupt ownership.</p>
    </section></div>`;
}
function assetsView(f,sub,param,extra,scope,pickNo){
  const options={tree:'Trade trees',player:'Player history',grades:'Draft grades'};
  const mode=Object.hasOwn(options,sub)?sub:'tree';
  const menu=Object.entries(options).map(([k,label])=>`<a href="#assets/${f}/${k}"${mode===k?' aria-current="true"':''}>${label}</a>`).join('');
  const match=mode==='grades'&&pickNo&&snapshots.find(s=>s.league===f&&s.year===Number(param));
  const selected=match&&match.draft.some(d=>d[0]===Number(pickNo)&&(extra==='all'||extra===d[2]))?Number(pickNo):null;
  const suffix=(mode==='tree'?[mode]:[mode,param,extra,mode==='grades'?scope:null]).filter(Boolean).map(v=>esc(String(v))).join('/');
  const html=mode==='grades'?assetDraftView(f,param,extra,scope,selected):mode==='player'?assetHistory(f,assetIndex(f),param):assetTreeView(f,assetIndex(f),param);
  if(mode==='grades'){
    const head=selected&&scope!=='original'?'':title('Trades & drafts','Draft grades')+formatTabs('assets',f,'/'+suffix);
    return `<div class="ax-page dv-page">${head}${html}<div class="tabs dv-more">${menu}</div></div>`;
  }
  return title('Trades & drafts',options[mode],coverage(f))+`<div class="ax-tabs">${formatTabs('assets',f,'/'+suffix)}<div class="tabs">${menu}</div></div>
    <div class="ax-page">${html}</div>`;
}
function bindAssets(f,scope){
  if($('axTrade'))$('axTrade').onchange=()=>{location.hash=`assets/${f}/tree/${$('axTrade').value}`;};
  if($('axYear')&&$('axOwner')){
    const update=()=>{location.hash=`assets/${f}/grades/${$('axYear').value}/${$('axOwner').value}${['first','original'].includes(scope)?'/'+scope:''}`;};
    $('axYear').onchange=$('axOwner').onchange=update;
  }
  if($('axSearch')){
    const index=[...assetIndex(f).values.values()].sort((a,b)=>assetLabel(a).localeCompare(assetLabel(b)));
    const clean=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
    $('axSearch').oninput=()=>{
      const query=clean($('axSearch').value);
      const items=index.filter(v=>clean(assetLabel(v)).includes(query));
      $('axMatches').innerHTML=!query?'':items.length?items.slice(0,24).map(v=>assetLink(v,f)).join('')+
        (items.length>24?'<small>Showing the first 24 matches. Type more to narrow the list.</small>':''):'<small>No matches</small>';
    };
  }
}
