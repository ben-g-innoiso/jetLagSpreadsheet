'use strict';

// One node per participant and one edge per distinct pair, independent of
// sender direction. Count a multi-party transaction once per participating pair.
function networkModel(transactions){
  const nodes=new Map(),links=new Map();
  for(const t of transactions){
    const ids=Object.keys(t.got).sort();
    ids.forEach((id,i)=>{
      nodes.set(id,(nodes.get(id)||0)+1);
      for(const other of ids.slice(i+1)){
        const key=id+'~'+other;
        if(!links.has(key))links.set(key,{a:id,b:other,key,items:[]});
        links.get(key).items.push(t);
      }
    });
  }
  return {
    nodes:[...nodes].map(([id,n])=>({id,n})).sort((a,b)=>a.id.localeCompare(b.id)),
    links:[...links.values()].sort((a,b)=>b.items.length-a.items.length||a.key.localeCompare(b.key))
  };
}

function networkState(f,yearValue,token='all'){
  const y=yearOptions(f).some(([v])=>v===Number(yearValue))?Number(yearValue):'all';
  const seasons=snapshots.filter(s=>inFormat(s,f)&&(y==='all'||y===s.year));
  const field=new Set(seasons.flatMap(s=>s.games.flatMap(g=>[g[1],g[2]])));
  const options=ownerChoices().filter(([k])=>field.has(k));
  const [raw,other]=String(token).split('~');
  const id=field.has(raw)?raw:'all';
  const partner=id!=='all'&&other!==id&&field.has(other)?other:'';
  const selected=id+(partner?'~'+partner:'');
  const list=deals.filter(t=>inFormat(t,f)&&(y==='all'||y===t.year));
  const model=networkModel(list);
  const include=t=>id==='all'||(t.got[id]&&(!partner||t.got[partner]));
  return {f,y,id,partner,selected,options,list,...model,filtered:list.filter(include)};
}

function networkDiagram({f,y,id,partner,nodes,links}){
  const url=token=>`#network/${f}/${y}/${token}`;
  const coords=new Map(nodes.map((r,i)=>{
    const angle=i*2*Math.PI/nodes.length-Math.PI/2;
    return [r.id,{x:245+185*Math.cos(angle),y:232+185*Math.sin(angle)}];
  }));
  const max=links[0]?.items.length||1;
  const highlighted=l=>id!=='all'&&[l.a,l.b].includes(id)&&(!partner||[l.a,l.b].includes(partner));
  const connected=new Set(links.filter(highlighted).flatMap(l=>[l.a,l.b]));
  const edge=l=>{
    const a=coords.get(l.a),b=coords.get(l.b),n=l.items.length;
    const path=`M${a.x},${a.y} Q${(a.x+b.x+245)/3},${(a.y+b.y+232)/3} ${b.x},${b.y}`;
    const label=`${name(l.a)} and ${name(l.b)} · ${n} ${n===1?'trade':'trades'}`;
    return `<a href="${url(l.b===id?l.b+'~'+l.a:l.key)}" aria-label="${label}" tabindex="-1"
      class="nw-edge ${highlighted(l)?'nw-focus':id==='all'?'':'nw-faint'}">
      <title>${label}</title><path d="${path}" stroke="transparent" stroke-width="12"/>
      <path d="${path}" stroke-width="${1+7*n/max}"/></a>`;
  };
  return `<svg class="nw-map" viewBox="0 0 490 480" role="group" aria-label="Trade partners and transaction counts">
    <circle cx="245" cy="232" r="185" fill="none" stroke="#325175" stroke-dasharray="3 7"/>
    ${[...links].reverse().sort((a,b)=>Number(highlighted(a))-Number(highlighted(b))).map(edge).join('')}
    ${nodes.map(t=>{
      const {x,y}=coords.get(t.id);
      const selected=t.id===id||t.id===partner;
      const label=`${name(t.id)} · ${t.n} ${t.n===1?'trade':'trades'}`;
      return `<a href="${url(t.id===id&&!partner?'all':t.id)}" aria-label="${label}"
        class="nw-node ${selected?'nw-active':connected.has(t.id)?'nw-neighbor':''}">
        <title>${label}</title><g transform="translate(${x} ${y})"><circle r="22"/><text y="7">${t.n}</text>
        <text class="nw-name" y="43">${name(t.id)}</text></g></a>`;
    }).join('')}</svg>`;
}

function networkView(f,y,id){
  const state=networkState(f,y,id);
  const {list,filtered,links,options,partner,selected}=state;
  const focus=state.id,base=`#network/${f}/${state.y}/`;
  const partners=links.filter(l=>focus==='all'||[l.a,l.b].includes(focus));
  const pairLabel=partner?`${name(focus)} & ${name(partner)}`:focus==='all'?'All owners':name(focus);
  const rows=partners.map(l=>{
    const other=l.a===focus?l.b:l.a;
    const label=focus==='all'?`${name(l.a)} & ${name(l.b)}`:name(other);
    const key=focus==='all'?l.key:`${focus}~${other}`;
    return `<a href="${base+key}"${selected===key?' aria-current="true"':''}>
      <span>${label}</span><i aria-hidden="true"><i style="width:${100*l.items.length/partners[0].items.length}%"></i></i>
      <b>${l.items.length}</b></a>`;
  });
  const heading=title('<a href="#trades/'+f+'">Trade tracker</a>','Trade network','Select an owner, then choose a partner to explore their trades.');
  const controls=`<div class="nw-filters">${formatTabs('network',f,`/${state.y}/${selected}`)}
    ${choose('Season','nwYear',[['all','All seasons'],...yearOptions(f)],state.y)}
    ${choose('Owner','nwOwner',[['all','All owners'],...options],focus)}
    ${focus==='all'?'':choose('Partner','nwPartner',[['all','All partners'],...options.filter(([k])=>k!==focus)],partner||'all')}</div>`;
  if(!list.length)return heading+controls+empty(`No trades saved for this selection. <a href="#network/${f}/all/all">See all seasons</a>`);
  const description=focus==='all'?'Busiest pairs':`${name(focus)}’s partners`;
  const summary=`<div class="nw-summary"><p class="kicker">${pairLabel}</p><h2>${filtered.length} ${filtered.length===1?'trade':'trades'}</h2>
    ${focus==='all'?`<p>${links.length} pairs across ${state.nodes.length} owners</p>`:
      `<p><a href="${base}all">All owners</a>${partner?` · <a href="${base+focus}">All ${name(focus)} deals</a>`:''}</p>`}</div>`;
  const cards=filtered.length?tradeCards(filtered.slice(0,6))+
    (filtered.length>6?`<details class="nw-more"><summary>Show ${filtered.length-6} earlier trades</summary>${tradeCards(filtered.slice(6))}</details>`:'')
    :empty(`No matching trades in this selection. <a href="${base}all">Clear owner filter</a>`);
  return heading+controls+`<div class="nw-layout">
    <div class="nw-board">${networkDiagram(state)}
      <p>Numbers show total trades. Thicker lines mean more shared deals.</p></div>
    <section class="box nw-list">${summary}<h3>${description}</h3>
      <div class="nw-links">${rows.slice(0,7).join('')||'<p class="fine">No partners this season.</p>'}
      ${rows.length>7?`<details${partner&&rows.slice(7).some(row=>row.includes('aria-current='))?' open':''}><summary>${rows.length-7} more partners</summary>${rows.slice(7).join('')}</details>`:''}</div>
    </section></div>`+
    (list.some(t=>Object.keys(t.got).length>2)?'<p class="fine">Each pair in a multi-owner deal counts once toward its shared total.</p>':'')+
    section(focus==='all'?'Deal history':pairLabel,partner?`compare/${focus}/${partner}/${f}`:`trades/${f}/${state.y}/${focus}`,partner?'Compare owners':'Trade tracker')+cards;
}

function bindNetwork(f,y,id){
  const yearSelect=$('nwYear'),who=$('nwOwner');
  if(!yearSelect||!who)return;
  const state=networkState(f,y,id);
  yearSelect.onchange=()=>{location.hash=`network/${f}/${yearSelect.value}/${state.selected}`;};
  const partner=$('nwPartner');
  if(partner)partner.onchange=()=>{location.hash=`network/${f}/${state.y}/${state.id}${partner.value==='all'?'':'~'+partner.value}`;};
  who.onchange=()=>{location.hash=`network/${f}/${state.y}/${who.value}`;};
}
