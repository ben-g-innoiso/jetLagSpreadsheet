'use strict';

function archiveState(page,f,y,selection,query,limit){
  const draft=page==='draft',size=draft?24:12;
  const [raw,other]=String(selection||'').split('~');
  const id=valid(raw)?raw:'all';
  const partner=!draft&&id!=='all'&&valid(other)&&other!==id?other:'';
  const selected=id+(partner?'~'+partner:'');
  const season=yearOptions(f).some(([v])=>v===Number(y))?Number(y):'all';
  let term='';
  try{term=decodeURIComponent(query||'');}catch{/* Ignore a malformed shared search. */}
  const count=Number.isSafeInteger(+limit)&&+limit>size?+limit:size;
  return {page,f,y:season,id,partner,selected,term,count,size,draft};
}
function archivePath(state,league=state.f){
  const {page,y,selected,term,count,size}=state;
  const search=term||count>size?'/'+encodeURIComponent(term):'';
  return `${page}/${league}/${y}/${selected}${search}${count>size?'/'+count:''}`;
}
function archiveMatches({draft,f,y,id,partner,term}){
  const query=term.trim().toLowerCase();
  const match=s=>inFormat(s,f)&&(y==='all'||s.year===y);
  if(draft)return snapshots.filter(match).flatMap(s=>s.draft
    .filter(([,,a,p,pos])=>(id==='all'||id===a)&&`${p} ${pos}`.toLowerCase().includes(query))
    .map(pick=>({s,pick})));
  return deals.filter(t=>match(t)&&(id==='all'||t.got[id])&&(!partner||t.got[partner])&&
    Object.values(t.got).flat().some(asset=>(Array.isArray(asset)?
      `${asset[0]} round ${asset[1]} ${owners[asset[2]]?.owner} ${assetLabel(asset)}`:asset).toLowerCase().includes(query)));
}
function archivePartner({draft,id,partner}){
  if(draft||id==='all')return '';
  return choose('Partner','tradePartner',[['all','All partners'],...ownerChoices().filter(([k])=>k!==id)],partner||'all');
}
function archivePage(state){
  const {f,draft,y,id,term}=state;
  return title('League archive',draft?'Draft room':'Deals',coverage(f))+
    `<div id="archiveFormats">${tabs(f,['both',...formats],l=>archivePath(state,l))}</div>
    <div class="filters archive-filters">
      ${choose('Season','year',[['all','All seasons'],...yearOptions(f)],y)}
      ${choose('Owner','filterOwner',ownerChoices(true),id)}
      <div id="archivePartner">${archivePartner(state)}</div>
      <label>Search<input type="search" placeholder="${draft?'Player or position':'Player or pick'}" id="search" autocomplete="off" value="${esc(term)}"></label>
    </div>
    <p class="fine">${draft?'Select a player for their grade, scoring history and comparisons.':'Choose an owner to filter by trade partner. Picks show their original owner. Dates are in UTC.'}</p>
    <div id="results"></div>`;
}
function archiveResults(state){
  const {draft,count,size}=state,list=archiveMatches(state),rows=list.slice(0,count);
  const label=draft?'pick':'trade',total=list.length;
  const more=total>count?`<button class="nav-action" id="archiveMore">Show ${Math.min(size,total-count)} more</button>`:'';
  const body=!draft?tradeCards(rows):!total?empty('No matching picks.'):
    `<div class="box draftTable">${table(['Draft','Player','Pos','Owner'],rows.map(({s,pick:[pick,round,a,p,pos]})=>
      tr(`${season(s)}<small>Round ${round} · #${pick}</small>`,`<a class="ax-link" href="#${dvPath(s,a,'career',pick)}">${esc(p)}<small>Pick breakdown ›</small></a>`,esc(pos),owner(a,s.league))))}</div>`;
  return `<div role="status">${section(total+' '+label+(total===1?'':'s'))}
    ${more?`<p class="fine">Showing ${count} of ${total}</p>`:''}</div>${body}${more}`;
}
function bindArchive(initial){
  let state=initial;
  const {page,f}=state;
  const draw=()=>{
    $('results').innerHTML=archiveResults(state);
    const more=$('archiveMore');
    if(more)more.onclick=()=>{
      const first=state.count;
      state.count+=state.size;
      save();
      $('results').querySelectorAll(state.draft?'tbody .ax-link':'.trade .ax-tree-link:first-child')[first]?.focus({preventScroll:true});
    };
  };
  const save=()=>{
    window.history?.replaceState(null,'','#'+archivePath(state));
    $('archiveFormats').innerHTML=tabs(f,['both',...formats],l=>archivePath(state,l));
    renderNavigation(page,f,f,state.y,state.selected);
    draw();
  };
  const filter=()=>{
    const id=$('filterOwner').value;
    const selection=id===state.id&&$('tradePartner')?id+'~'+$('tradePartner').value:id;
    const changed=id!==state.id;
    state=archiveState(page,f,$('year').value,selection,encodeURIComponent($('search').value));
    if(changed){
      $('archivePartner').innerHTML=archivePartner(state);
      if($('tradePartner'))$('tradePartner').onchange=filter;
    }
    save();
  };
  $('year').onchange=$('filterOwner').onchange=$('search').oninput=filter;
  if($('tradePartner'))$('tradePartner').onchange=filter;
  draw();
}
