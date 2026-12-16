'use strict';

const chartsModes={matrix:'Performance matrix',schedule:'Schedule grid',career:'Career trends',activity:'Trade & waiver activity'};
const chartsHref=(state,id=state.id,mode=state.mode)=>'#charts/'+state.f+'/'+mode+'/'+state.y+'/'+id;
const chartsColors=id=>{
  const p=museumPalette(id);
  return '--ch-field:'+p.field+';--ch-ink:'+p.ink+';--ch-trim:'+p.trim;
};
const chartsCurrent=(a,b)=>a===b?' aria-current="true"':'';
const chartsYears=list=>[...new Set(list.map(s=>s.year))].sort((a,b)=>b-a);

// A season counts once per format. Use the actual bracket, including corrected
// entrants. The earlier books only preserve the final placement table.
function chartsMatrixRows(books){
  const map=new Map();
  for(const s of books){
    const bracket=postseason.seasons.find(v=>v.year===s.year&&v.league===s.league)?.winners||[];
    const field=new Set(bracket.flatMap(g=>[g.a,g.b]).filter(Boolean));
    for(const {teamId:id,place} of s.results){
      if(!map.has(id))map.set(id,{id,n:0,trips:0,places:0,rings:0});
      const r=map.get(id);
      r.n++;
      r.trips+=Number(field.size===6?field.has(id):place<=6);
      r.places+=place;
      r.rings+=Number(place===1);
    }
  }
  return [...map.values()].map(r=>({...r,rate:r.trips/r.n,avg:r.places/r.n}))
    .sort((a,b)=>b.rate-a.rate||a.avg-b.avg||b.rings-a.rings||a.id.localeCompare(b.id));
}

// Keep circles at their exact data coordinates. Place labels in empty space
// with a leader when needed, including for owners with identical records.
function chartsLayout(rows,limit){
  const marks=rows.map(r=>({...r,x:66+706*r.rate,y:48+372*(r.avg-1)/(limit-1),radius:Math.sqrt(49+142*r.rings)}));
  const used=marks.map(({x,y,radius})=>({x,y,w:radius+3,h:radius+3}));
  for(const m of marks){
    const w=owners[m.id].owner.length*4.6+6,h=11;
    let best=null;
    for(let d=0;d<=400;d+=24){
      if(best&&d>best.cost)break;
      for(const dy of d?[d,-d]:[0])for(const dir of m.x>420?[-1,1]:[1,-1]){
        for(let pad=0;pad<400;pad+=16){
          const x=m.x+dir*(m.radius+6+w+pad),y=m.y+dy;
          if(x-w<44||x+w>808||y-h<26||y+h>442)continue;
          const cost=Math.hypot(d*1.2,pad);
          if(best&&cost>=best.cost)break;
          if(used.some(t=>Math.abs(t.x-x)<t.w+w&&Math.abs(t.y-y)<t.h+h))continue;
          best={x,y,w,h,cost};
          break;
        }
      }
    }
    if(best)used.push(best);
    m.label=best;
  }
  return marks;
}
function chartsMatrix(state){
  const {books,id}=state;
  const rows=chartsMatrixRows(books);
  if(!rows.length)return empty('No final standings for this period.');
  const focus=rows.find(r=>r.id===id);
  const years=chartsYears(books),limit=Math.max(12,...books.map(s=>s.results.length));
  const marks=chartsLayout(rows,limit).sort((a,b)=>Number(a.id===id)-Number(b.id===id));
  const bubble=m=>{
    const {x,y,radius:r,label:t}=m;
    const info=name(m.id)+' · '+pct(m.trips,m.n)+' playoffs · '+fixed(m.avg)+' average finish · '+m.rings+' titles';
    return `<a href="${chartsHref(state,m.id)}" class="ch-mark" style="${chartsColors(m.id)}" aria-label="${info}"${chartsCurrent(m.id,id)}>
      <title>${info}</title>
      ${t?`<rect x="${t.x-t.w}" y="${t.y-t.h}" width="${2*t.w}" height="${2*t.h}" rx="5"/>
      <text x="${t.x}" y="${t.y+5}">${name(m.id)}</text>`:''}
      <circle cx="${x}" cy="${y}" r="${r}"/>
      ${m.rings?`<text class="ch-rings" x="${x}" y="${y+5}">${m.rings}</text>`:''}</a>`;
  };
  const ticks=[1,3,6,9,12,...(limit>12?[limit]:[])];
  return `<section class="box ch-panel">
    <div class="ch-caption">${kicker('Final standings · '+(years.length>1?years.at(-1)+'–':'')+years[0])}
    <h2>Who keeps making the playoffs?</h2>
    <p class="fine">Owners farther right made the playoffs more often. Lower finishing ranks sit higher on the chart. Larger bubbles show more championships. Select a name or bubble to inspect a career.</p></div>
    <div class="ch-matrix">
    <div class="ch-scroll" tabindex="0" role="region" aria-label="Performance matrix">
    <svg class="ch-plot" viewBox="0 0 820 505" role="group" aria-label="Playoff frequency versus average finish, with title counts">
      <rect x="66" y="48" width="706" height="372" fill="#f6f9fc"/>
      <text x="40" y="16">Average finish</text>
      ${ticks.map(n=>{
        const y=48+372*(n-1)/(limit-1);
        return `<path d="M66 ${y}H772"/><text x="34" y="${y+5}" text-anchor="end">#${n}</text>`;
      }).join('')}
      ${[0,25,50,75,100].map(n=>`<path d="M${66+n*7.06} 48V420"/><text x="${66+n*7.06}" y="463" text-anchor="middle">${n}%</text>`).join('')}
      <text x="419" y="494" text-anchor="middle">Playoff frequency</text>
      <g class="ch-leaders">${marks.filter(m=>m.label).map(m=>`<path d="M${m.x} ${m.y} L${m.label.x} ${m.label.y}" stroke="${museumPalette(m.id).field}"/>`).join('')}</g>
      ${marks.map(bubble).join('')}
    </svg></div>
    <aside class="ch-focus" style="${chartsColors(id)}">
      ${kicker('Career record')}<h3>${name(id)}</h3>
      <div><strong>${pct(focus.trips,focus.n)}</strong><span>Playoffs · ${focus.trips} of ${focus.n}</span></div>
      <div><strong>${fixed(focus.avg)}</strong><span>Average finish</span></div>
      <div><strong>${focus.rings}</strong><span>${focus.rings===1?'Championship':'Championships'}</span></div>
      <a href="${chartsHref(state,id,'career')}">See scoring history →</a>
    </aside></div>
    <p class="fine ch-note">Each completed season in each league counts once. Where brackets are missing, the top six in the final table count as playoff teams. ${limit>12?'The 2017 field had 14 teams. ':''}Select a name to bring an overlapping bubble forward.</p>
    <details class="ch-details"><summary>All ${rows.length} owners and exact figures</summary>
    ${table(['Owner','Playoffs','Frequency','Avg finish','Titles'],rows.map(r=>tr(
      `<a href="${chartsHref(state,r.id)}"${chartsCurrent(r.id,id)}>${name(r.id)}</a>`,
      r.trips+' / '+r.n,pct(r.trips,r.n),fixed(r.avg),r.rings)))}</details></section>`;
}

function chartsSchedule(s,id){
  const model=analyticsModel(s);
  const rows=[...model.rows].sort((a,b)=>name(a.id).localeCompare(name(b.id)));
  const row=r=>{
    const sims=rows.map(c=>analyticsReplay(model,r.id,c.id));
    const wins=sims.map(g=>g.w+g.t/2);
    const description=`${name(r.id)} went ${wl(r)}. With the same scores across all ${rows.length} schedules, the range was ${Math.min(...wins)} to ${Math.max(...wins)} wins.`;
    const cells=rows.map((c,i)=>{
      const sim=sims[i],v=sim.delta;
      const cls=r===c?'real':v>0?'gain':v<0?'loss':'flat';
      const title=r===c?`${name(r.id)} · Actual record ${wl(r)}`:
        `${name(r.id)} on ${name(c.id)}’s schedule · ${wl(sim)} · Actual ${wl(r)} · ${v>0?'+':''}${v} ${Math.abs(v)===1?'win':'wins'}`;
      return `<td><a class="ch-${cls}" href="${analyticsLink(s.league,'swap',s.year,r.id,c.id)}" title="${title}" aria-label="${title}">${wins[i]}${v?'<small aria-hidden="true">'+(v>0?'↑':'↓')+'</small>':''}</a></td>`;
    }).join('');
    return {description,html:`<tr><th scope="row" style="${chartsColors(r.id)}"><a href="#charts/${s.league}/schedule/${s.year}/${r.id}"${chartsCurrent(id,r.id)}>${name(r.id)}</a></th>${cells}</tr>`};
  };
  const data=rows.map(row),focus=data[rows.findIndex(r=>r.id===id)];
  return `<section class="box ch-panel"><div class="ch-caption">
    ${kicker(season(s)+' · Through Week '+s.through)}<h2>Same scores, different opponents</h2>
    <p class="fine">Each row keeps one owner’s scores. Each column supplies a schedule. Select a win total for the weekly replay.</p>
    <div class="ch-key"><b class="ch-real">Actual</b><b class="ch-gain">↑ More wins</b><b class="ch-loss">↓ Fewer wins</b><b class="ch-flat">No change</b></div>
    <p class="ch-read">${focus?.description||name(id)+' has no games here. Select a row to see its range.'}</p></div>
    <div class="ch-scroll ch-heat" role="region" tabindex="0" aria-label="${season(s)} schedule swaps">
    <table><thead><tr><th scope="col">Scores ↓<br>Schedule →</th>${rows.map(r=>`<th scope="col" style="${chartsColors(r.id)}"><span>${name(r.id)}</span></th>`).join('')}</tr></thead>
      <tbody>${data.map(r=>r.html).join('')}</tbody></table></div>
    <p class="fine ch-note">Ties count half. Head-to-head games stay intact. Each cell replays a separate scenario.</p></section>`;
}

// Official game scores override the historical aggregate when both exist.
// Calculate each season's baseline over team-games, not a mean of owners' means.
function chartsHistory(books,logs){
  const seasons=new Map();
  const record=(s,rows)=>{
    const n=sum(rows,r=>r.w+r.l+r.t);
    if(n)seasons.set(s.league+s.year,{year:s.year,league:s.league,through:s.through,rows,ppg:sum(rows,r=>r.pf)/n});
  };
  for(const s of books)record(s,s.results.map(r=>({id:r.teamId,w:r.wins,l:r.losses,t:r.ties||0,pf:r.points})));
  for(const s of logs)record(s,allPlay(s));
  return [...seasons.values()].sort((a,b)=>a.year-b.year);
}
function chartsWinRates(seasons){
  const totals=new Map();
  for(const s of seasons)for(const r of s.rows){
    if(!totals.has(r.id))totals.set(r.id,{id:r.id,w:0,l:0,t:0});
    const a=totals.get(r.id);
    a.w+=r.w;a.l+=r.l;a.t+=r.t;
  }
  return [...totals.values()].filter(r=>r.w+r.l+r.t)
    .map(r=>({...r,rate:(r.w+r.t/2)/(r.w+r.l+r.t)}))
    .sort((a,b)=>b.rate-a.rate||b.w-a.w||a.id.localeCompare(b.id));
}
function chartsTrend(seasons,id){
  const l=seasons[0].league;
  const points=seasons.map(s=>{
    const r=s.rows.find(t=>t.id===id);
    const n=r?r.w+r.l+r.t:0;
    return {...s,r,value:n?r.pf/n:null};
  });
  const played=points.filter(p=>p.value!==null),latest=played.at(-1);
  if(!latest)return empty(name(id)+' has no regular-season games in '+labels[l]+' for this period.');
  const values=[...played.map(p=>p.value),...points.map(p=>p.ppg)];
  const low=Math.floor((Math.min(...values)-2)/5)*5;
  const step=Math.max(5,Math.ceil((Math.max(...values)+2-low)/20)*5);
  const x=i=>points.length>1?49+i*474/(points.length-1):286;
  const y=n=>204-41*(n-low)/step;
  const series=(key,cls)=>{
    let path='';
    const marks=points.map((p,i)=>{
      if(p[key]===null)return '';
      const a=x(i),b=y(p[key]);
      path+=(i&&points[i-1][key]!==null?'L':'M')+a+' '+b+' ';
      const label=`<title>${p.year} · ${key==='ppg'?'League':name(id)} · ${fixed(p[key])} PPG</title>`;
      return key==='ppg'?`<rect x="${a-4}" y="${b-4}" width="8" height="8">${label}</rect>`:
        `<circle cx="${a}" cy="${b}" r="5">${label}</circle>`;
    }).join('');
    return `<g class="${cls}"><path d="${path}"/>${marks}</g>`;
  };
  const latestYear=latest.year+(latest.through?' · Through Week '+latest.through:'');
  return `<section class="box ch-panel" style="${chartsColors(id)}">
    <div class="ch-caption">${kicker(labels[l]+' · '+latestYear)}
      <h2>${name(id)} · ${fixed(latest.value)} PPG</h2>
      <p class="fine">${signed(latest.value-latest.ppg)} vs. the league average of ${fixed(latest.ppg)} in ${latest.year}.</p>
      <p class="ch-legend"><b>● ${name(id)}</b><b>□ League average</b></p>
    </div><div class="ch-scroll" tabindex="0" role="region" aria-label="${labels[l]} career scoring history">
      <svg class="ch-line" viewBox="0 0 558 245" role="img" aria-label="${name(id)} and ${labels[l]} average points per game from ${points[0].year} through ${points.at(-1).year}">
      ${[0,1,2,3,4].map(i=>`<path d="M49 ${204-i*41}H523"/><text x="36" y="${209-i*41}" text-anchor="end">${low+i*step}</text>`).join('')}
      ${points.map((p,i)=>`<text x="${x(i)}" y="231" text-anchor="middle">${points.length>8?'’'+String(p.year).slice(-2):p.year}</text>`).join('')}
      ${series('ppg','ch-baseline')+series('value','ch-series')}</svg>
    </div><details class="ch-details"><summary>Season scores and records</summary>
    ${table(['Season','Record','PPG','League','Gap'],points.map(p=>tr(
      `<a href="#museum/${l}/yearbook/${p.year}/${p.r?id:'all'}">${p.year}</a>`,
      p.r?wl(p.r):'—',p.r?fixed(p.value):'—',fixed(p.ppg),p.r?signed(p.value-p.ppg):'—')))}</details></section>`;
}
function chartsCareer(state){
  const {hist,id}=state;
  const rates=chartsWinRates(hist);
  const win=r=>`<a class="ch-rate" href="${chartsHref(state,r.id)}" style="${chartsColors(r.id)}"${chartsCurrent(r.id,id)}>
    <b>${name(r.id)}</b><span>${wl(r)}</span><i aria-hidden="true"><i style="width:${100*r.rate}%"></i></i><strong>${pct(r.rate,1)}</strong></a>`;
  return `<div class="ch-columns">${formats.map(l=>hist.filter(s=>s.league===l)).filter(list=>list.length)
    .map(list=>chartsTrend(list,id)).join('')}</div>
    <section class="box ch-panel">
    <div class="ch-caption">${kicker('Regular season · Through '+hist.at(-1).year)}
    <h2>Career win percentage</h2>
    <p class="fine">Each game counts once, ties count half. The center line marks 50%. Select an owner for their scoring history.</p></div>
    <div class="ch-rates">${rates.map(win).join('')}</div></section>
    <p class="fine">Points per game use official weekly scores when available and season totals for earlier years. Gaps mark seasons the owner missed. Each league has its own scoring average.</p>`;
}

// Attribute starts to the exact acquisition spell, not just a player ID.
// In Dynasty, later seasons and earlier acquisitions must both stay out.
function chartsActivityRows(s){
  const v=officeData(s.league,s.year);
  if(!v||!boxSeason(s.league,s.year))return null;
  const week=Math.min(v.through,s.through);
  const rows=Object.keys(v.rosters).map(id=>({id,trade:[],wire:[]}));
  const moves=new Map();
  for(const m of v.moves){
    if(m.week>week)continue;
    const type=m.type==='trade'?'trade':officeWireType(m.type)&&m.adds.length?'wire':null;
    if(!type)continue;
    const item={...m,points:0,starts:0};
    const r=rows.find(a=>a.id===m.owner);
    if(!r)continue;
    r[type].push(item);
    moves.set(m.owner+'/'+m.id,item);
  }
  for(const a of officeScore(v).starts){
    if(a.year!==s.year||a.week>week||a.add?.year!==s.year)continue;
    const item=moves.get(a.owner+'/'+a.add.id);
    if(item){item.starts++;item.points+=a.points;}
  }
  const group=type=>rows.map(r=>{
    const entries=r[type],count=entries.length,points=sum(entries,a=>a.points);
    return {id:r.id,count,points,starts:sum(entries,a=>a.starts),used:entries.filter(a=>a.starts).length,
      rate:count?points/count:null,claims:entries.filter(a=>a.type==='waiver').length};
  });
  return {week,wire:group('wire'),trade:group('trade'),deals:new Set(rows.flatMap(r=>r.trade.map(a=>a.id))).size};
}
const chartsMeasures={count:'Moves',points:'Starter points',rate:'Points per move'};
function chartsActivity(s,id,key='count'){
  const data=chartsActivityRows(s);
  if(!data)return empty('No transaction and lineup records for '+season(s)+'.');
  const panel=type=>{
    const wire=type==='wire';
    const rows=data[type].sort((a,b)=>(b[key]??-Infinity)-(a[key]??-Infinity)||b.count-a.count||a.id.localeCompare(b.id));
    const top=Math.max(1,...rows.map(r=>Math.abs(r[key]||0)));
    const list=rows.filter(r=>r.count);
    const title=wire?'Waivers & free agents':'Trades';
    const link=wire?'#office/'+s.league+'/wire/'+s.year+'/all':'#network/'+s.league+'/'+s.year+'/all';
    const count=wire?sum(rows,r=>r.count):data.deals;
    if(!count)return `<section class="box ch-panel"><div class="ch-caption"><h3>${title}</h3>
      <p class="fine">No ${wire?'pickups':'trades'} through Week ${data.week}.</p></div></section>`;
    const row=r=>{
      const split=wire?r.claims+' claims · '+(r.count-r.claims)+' free agents':r.used+' deals with starts';
      const url='#office/'+s.league+'/'+(wire?'wire':'review')+'/'+s.year+'/'+r.id;
      const value=r[key]===null?'—':key==='count'?r.count:fixed(r[key]);
      const color=r[key]<0?' ch-debit':'';
      return `<tr style="${chartsColors(r.id)}"${r.id===id?' class="ch-chosen"':''}>
        <td>${r.count?`<a href="${url}" title="${name(r.id)} · ${split}">${name(r.id)}</a>`:name(r.id)}</td>
        <td class="ch-amount"><span><i aria-hidden="true"><i class="${color}" style="width:${100*Math.abs(r[key]||0)/top}%"></i></i><b>${value}</b></span></td>
        <td>${r.starts}</td><td>${key==='count'?fixed(r.points):r.count}</td><td>${key==='rate'?fixed(r.points):r.rate===null?'—':fixed(r.rate)}</td></tr>`;
    };
    const selected=rows.find(r=>r.id===id);
    return `<section class="box ch-panel"><div class="ch-caption">
      <h3>${title} · ${count}</h3>
      <p class="fine">${list.length} owners · ${fixed(sum(rows,r=>r.points))} starter points · <a href="${link}">${wire?'Pickup log':'Trade network'} →</a></p>
      ${selected?.count?`<p class="ch-focusline">${name(id)} · ${wire?selected.claims+' claims and '+(selected.count-selected.claims)+' free agents':selected.count+' trades'} · ${selected.used} led to starts</p>`:''}
    </div>${table(['Owner',key==='rate'?'Pts / move':key==='count'?'Moves':'Points','Starts',key==='count'?'Points':'Moves',key==='rate'?'Points':'Pts / move'],rows.map(row))}</section>`;
  };
  return `<div class="ch-activity"><h2>${season(s)} · Through Week ${data.week}</h2><div class="ch-columns">${panel('trade')+panel('wire')}</div></div>`;
}

function chartsState(f,mode,y,id){
  if(!formats.includes(f))f='both';
  if(!Object.hasOwn(chartsModes,mode))mode='matrix';
  const career=mode==='career',multi=career||mode==='matrix';
  const history=completed.filter(s=>inFormat(s,f));
  const logs=snapshots.filter(s=>inFormat(s,f)&&s.through>0);
  const years=chartsYears(multi?history.concat(logs):logs);
  const selected=chartsYears(completed.concat(snapshots)).find(n=>String(n)===String(y));
  y=selected??years[0]??year;
  const books=history.filter(s=>s.year<=y);
  const list=logs.filter(s=>multi?s.year<=y:s.year===y);
  const hist=career?chartsHistory(books,list):[];
  const ids=new Set(multi?career?hist.flatMap(s=>s.rows.map(r=>r.id)):books.flatMap(s=>s.results.map(r=>r.teamId))
    :list.flatMap(s=>s.games.flatMap(g=>[g[1],g[2]])));
  const choices=teams.filter(t=>ids.has(t.id)).map(t=>[t.id,t.owner]).sort((a,b)=>a[1].localeCompare(b[1]));
  if(!ids.has(id))id=ids.has('bennyg')?'bennyg':choices[0]?.[0]||'bennyg';
  return {f,mode,y,id,years,choices,books,list,hist,multi};
}
function chartsView(f,mode,y,id){
  const state=chartsState(f,mode,y,id);
  const absent=state.choices.length&&Object.hasOwn(owners,id)&&id!==state.id?
    `<p class="fine">${name(id)} has no records for this selection. Showing ${name(state.id)}.</p>`:'';
  ({f,mode,y,id}=state);
  const {choices,years,list,multi}=state;
  const tabs=Object.entries(chartsModes).map(([key,text])=>
    `<a href="${chartsHref(state,id,key)}"${chartsCurrent(mode,key)}>${text}</a>`).join('');
  const showYear=years.includes(y);
  const controls=`<div class="ch-modes">${tabs}</div><div class="ch-filters">
    ${formatTabs('charts',f,'/'+mode+'/'+y+'/'+id)}
    ${choose(multi?'Through':'Season','ch-year',[...(showYear?[]:[[y,y+' · unavailable']]),...years.map(n=>[n,n])],y)}
    ${choices.length?choose('Owner','ch-owner',choices,id):''}
    ${mode==='activity'?choose('Rank by','ch-measure',Object.entries(chartsMeasures),'count'):''}</div>${absent}`;
  let body;
  if(!choices.length)body=empty('No records for this selection. Choose a different year or league.');
  else if(mode==='matrix')body=chartsMatrix(state);
  else if(mode==='career')body=chartsCareer(state)+review(list);
  else {
    const caveat=f==='both'&&list.length===1?`<p class="fine">${y} has weekly records for ${labels[list[0].league]} only.</p>`:'';
    body=caveat+(mode==='schedule'?review(list)+list.map(s=>chartsSchedule(s,id)).join(''):
      `<p class="fine">Each trade counts once per owner, including deals for picks. Pickups include successful claims and free-agent signings. Points per move includes moves that produced no starts.</p>
       <div id="ch-boards">${list.map(s=>chartsActivity(s,id)).join('')}</div>
       <p class="fine">Includes preseason moves through the last regular-season week shown. Points come from that season’s box scores while the owner held the player. Later seasons, draft picks and commissioner adjustments earn no points. Select an owner in the table for the underlying moves.</p>`);
  }
  return `<div class="ch-wrap">${title('<a href="#analytics/'+f+'">Analytics</a>','League charts')+controls+body}</div>`;
}
function bindCharts(f,mode,y,id){
  const when=$('ch-year'),who=$('ch-owner'),metric=$('ch-measure');
  if(!when)return;
  const state=chartsState(f,mode,y,id);
  const go=()=>{
    const next=chartsState(state.f,state.mode,when.value,who?.value);
    location.hash=chartsHref(next,state.choices.some(([k])=>k===who?.value)?who.value:next.id);
  };
  when.onchange=go;
  if(who)who.onchange=go;
  if(metric&&$('ch-boards'))metric.onchange=()=>{
    const key=Object.hasOwn(chartsMeasures,metric.value)?metric.value:'count';
    $('ch-boards').innerHTML=state.list.map(s=>chartsActivity(s,state.id,key)).join('');
  };
  const mark=document.querySelector?.('.ch-mark[aria-current]');
  if(mark){
    const rail=mark.closest('.ch-scroll');
    if(rail.scrollWidth>rail.clientWidth){
      const box=mark.getBoundingClientRect();
      rail.scrollLeft+=box.left-rail.getBoundingClientRect().left+(box.width-rail.clientWidth)/2;
    }
  }
  for(const grid of document.querySelectorAll?.('.ch-heat')||[]){
    const text=grid.parentElement.querySelector('.ch-read'),original=text.textContent;
    grid.onmouseover=grid.onfocusin=event=>{
      const a=event.target.closest('td a');
      text.textContent=a?.title||original;
    };
    grid.onmouseleave=grid.onfocusout=()=>{text.textContent=original;};
  }
}
