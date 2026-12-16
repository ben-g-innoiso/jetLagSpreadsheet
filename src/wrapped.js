'use strict';

// Season totals and the weekly scorebook are separate sources. In particular,
// a year may have two final tables but a weekly archive in just one league.
function wrState(format,yearKey,ownerKey){
  const f=formats.includes(format)?format:'both';
  const books=museumBooks(f),years=museumYears(books);
  const y=years.find(v=>String(v)===String(yearKey))||years[0];
  const pool=books.filter(s=>s.year===y),ids=new Set(pool.flatMap(s=>s.results.map(r=>r.teamId)));
  const id=teams.some(t=>t.id===ownerKey)?ownerKey:ids.has('bennyg')?'bennyg':ids.values().next().value;
  if(id)ids.add(id);
  const rows=pool.flatMap(s=>{
    const r=s.results.find(r=>r.teamId===id);
    if(!r)return [];
    const {league}=s;
    const log=snapshots.find(t=>t.year===y&&t.league===league);
    const bracket=postseason?.seasons?.find(t=>t.year===y&&t.league===league);
    const weeks=(log?.games||[]).filter(([w,a,b,x,z])=>w<=log.through&&w<=14&&(a===id||b===id)&&Number.isFinite(x)&&Number.isFinite(z))
      .map(([week,a,b,x,z])=>{
        const us=a===id?x:z,them=a===id?z:x;
        const delta=Math.round(us*100)-Math.round(them*100);
        return {league,year:y,week,us,them,other:a===id?b:a,delta,result:delta>0?'W':delta<0?'L':'T'};
      }).sort((a,b)=>a.week-b.week);
    const rank=1+s.results.filter(v=>v.points>r.points).length;
    return [{...r,league,year:y,live:!!s.live,through:s.through,bracket,weeks,rank,
      record:wl({w:r.wins,l:r.losses,t:r.ties}),scores:s.results.map(v=>v.points).sort((a,b)=>b-a)}];
  });
  const live=rows.some(r=>r.live);
  const weeks=rows.flatMap(r=>r.weeks).sort((a,b)=>a.week-b.week||a.league.localeCompare(b.league));
  const scope=rows.length===2?'Both leagues':rows.length?labels[rows[0].league]:labels[f];
  const status=live?'Through Week '+Math.min(...rows.filter(r=>r.live).map(r=>r.through)):'Final edition';
  const options=years.map(v=>[v,v]);
  return {f,y,id,options,owners:museumOptions(ids),rows,weeks,live,status,scope,who:id?museumTeam(id):''};
}

function wrStar(st){
  const starts=new Map();
  for(const g of st.weeks){
    const count=boxSeason(g.league,g.year)?.slots.length||0;
    for(const [p,value] of weekBox(g.league,g.year,g.week,st.id).slice(0,count)){
      if(String(p)==='0'||!Number.isFinite(value))continue;
      const star=starts.get(p)||{p,total:0,perf:[]};
      star.total+=Math.round(value*100);
      star.perf.push({g,value});
      starts.set(p,star);
    }
  }
  const list=[...starts.values()].sort((a,b)=>b.total-a.total);
  if(!list.length)return;
  const first=list[0];
  const best=first.perf.slice().sort((a,b)=>b.value-a.value)[0];
  return {...first,best,tied:first.total===list[1]?.total};
}

const wrGameLink=(g,id)=>['#box/'+g.league+'/'+g.year+'/'+g.week+'/'+id,'Week '+g.week+' box score'];
const wrNum=(n,unit)=>n+' '+unit+(n===1?'':'s');
const wrScore=g=>`${fixed(g.us)}–${fixed(g.them)}`;
function wrCover(st){
  const {id,f,y,who,rows,weeks}=st;
  const record={w:sum(rows,r=>r.wins),l:sum(rows,r=>r.losses),t:sum(rows,r=>r.ties||0)};
  const rings=rows.filter(r=>r.place===1);
  const best=rows.slice().sort((a,b)=>a.rank-b.rank)[0];
  const prior=entries(id,best.league).filter(v=>v.year<y);
  let heading=`${who}, your ${y} in ${wrNum(record.w+record.l+record.t,'game')}.`;
  let copy=`You put up ${fixed(best.points)} points in ${labels[best.league]}, good for No. ${best.rank} in scoring.`;
  if(prior.length&&best.points>Math.max(...prior.map(v=>v.points))){
    copy+=` That’s your highest total in ${wrNum(prior.length+1,'season')} in this league.`;
  }
  if(rings.length){
    heading=rings.length===2?'Two leagues. Two trophies.':`${who}, you won it all.`;
    const r=rings[0],titles=entries(id,r.league).filter(v=>v.place===1&&v.year<=y).length;
    copy=`You finished the regular season at No. ${r.regularSeasonRank}, then won the ${labels[r.league]} championship. ${titles===1?'Your first in this league.':'That made it '+titles+' titles in this league.'}`;
    if(rings.length===2)copy='You took both the Dynasty and Redraft championships in the same year.';
  }else if(rows.length===2&&rows.every(r=>r.weeks.length)){
    const pairs=rows[0].weeks.map(g=>[g,rows[1].weeks.find(h=>h.week===g.week)]).filter(([,b])=>b);
    const doubles=pairs.filter(([a,b])=>a.delta>0&&b.delta>0);
    const split=pairs.filter(([a,b])=>a.delta*b.delta<0);
    if(doubles.length){
      const [a,b]=doubles.sort(([a,b],[c,d])=>c.delta+d.delta-a.delta-b.delta)[0];
      heading=doubles.length===1?'One perfect doubleheader.':`${doubles.length} perfect doubleheaders.`;
      copy=`In Week ${a.week} you beat ${museumTeam(a.other)} in ${labels[a.league]} and ${museumTeam(b.other)} in ${labels[b.league]}. Your combined margin was ${fixed((a.delta+b.delta)/100)} points.`;
    }else if(split.length){
      heading='One up, one down.';
      copy=`You won one game and lost the other in ${split.length} of ${pairs.length} shared weeks. `+copy;
    }
  }else if(weeks.length){
    const one=rows.find(r=>r.weeks.length);
    const first=one.weeks.find(g=>g.delta>0);
    let streak=0,longest=0,end=0;
    for(const g of one.weeks){
      streak=g.delta>0?streak+1:0;
      if(streak>longest){longest=streak;end=g.week;}
    }
    if(longest>=3){
      heading=`${longest} straight wins.`;
      copy=`Nobody got past you in ${labels[one.league]} from Week ${end-longest+1} to Week ${end}. `+copy;
    }else if(first){
      copy=`Your first ${labels[one.league]} win came in Week ${first.week}, ${wrScore(first)} over ${museumTeam(first.other)}. `+copy;
    }
  }
  return {key:'cover',label:'Cover',heading,copy,title:who,value:wl(record),sub:'Regular season',
    lines:rows.map(r=>`${labels[r.league]}   /   ${r.record}   /   ${fixed(r.points)} PF`),
    links:[['#museum/'+f+'/cards/'+y+'/'+id,'Trading card'],['#team/'+id+'/'+f,'Owner profile']]};
}

function wrWeekly(st){
  const {id,weeks,rows,y}=st;
  if(!weeks.length)return [];
  const peak=weeks.slice().sort((a,b)=>b.us-a.us)[0];
  const narrow=weeks.slice().sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta))[0];
  const run=rows.find(r=>r.league===peak.league).weeks;
  const rest=run.filter(g=>g!==peak);
  const avg=rest.length?sum(rest,g=>g.us)/rest.length:peak.us;
  const n=weeks.filter(g=>Math.abs(g.delta)<500);
  const margin=fixed(Math.abs(narrow.delta)/100);
  const league=labels[narrow.league],other=museumTeam(narrow.other);
  const neck=narrow.delta>0?'Won by':'Lost by';
  const otherScores=snapshots.find(s=>s.year===y&&s.league===narrow.league).games
    .filter(([w,a,b])=>w===narrow.week&&a!==id&&b!==id).flatMap(g=>g.slice(3,5));
  const beaten=otherScores.filter(x=>x<narrow.us).length;
  const closeRecord=wl({w:n.filter(g=>g.delta>0).length,l:n.filter(g=>g.delta<0).length,t:n.filter(g=>!g.delta).length});
  const closeLine=narrow.delta===0?`You and ${other} tied at ${fixed(narrow.us)}.`:
    `${narrow.delta>0?'You edged '+other:other+' edged you'} by ${margin} points in Week ${narrow.week}.`;
  const peakLine=`You ${peak.delta>0?'beat':peak.delta<0?'lost to':'tied'} ${museumTeam(peak.other)} ${wrScore(peak)}.`;
  const deck=[{
    key:'peak',label:'Best week',title:'High score',sub:`${labels[peak.league]} · Week ${peak.week}`,value:fixed(peak.us),
    heading:peak.delta<0?'Your best still came up short.':`Week ${peak.week} was your week.`,
    copy:`${peakLine} `+(rest.length?`Your other ${labels[peak.league]} games averaged ${fixed(avg)} points. You topped that by ${fixed(peak.us-avg)}.`:`That’s your first ${labels[peak.league]} game of the year.`),
    lines:[`${peak.result}   /   ${wrScore(peak)}`,`vs ${museumTeam(peak.other)}`],
    chart:run.map(g=>g.us),at:run.indexOf(peak),links:[wrGameLink(peak,id),['#recaps/'+peak.league+'/'+y+'/'+peak.week,'Weekly edition']]
  },{
    key:'edge',label:'Closest game',title:narrow.delta?'Photo finish':'Dead heat',sub:`${league} · Week ${narrow.week}`,value:narrow.delta?neck+' '+margin:'Tie game',
    heading:narrow.delta===0?'Nobody blinked.':narrow.delta>0?'Just enough.':'That one stung.',
    copy:closeLine+(otherScores.length?` Your ${fixed(narrow.us)} would have beaten ${beaten} of the other ${otherScores.length} ${league} teams.`:'')+
      (n.length>1?` You went ${closeRecord} in games decided by fewer than five points.`:''),
    rival:narrow.other,lines:[`${st.who}   /   ${fixed(narrow.us)}`,`${other}   /   ${fixed(narrow.them)}`],
    links:[wrGameLink(narrow,id),['#compare/'+id+'/'+narrow.other+'/'+narrow.league,'Head to head']]
  }];
  const star=wrStar(st);
  if(star){
    const {p,total,perf,best,tied}=star,player=playerName(p);
    const played=new Set(perf.map(a=>a.g.league));
    const format=played.size>1?'both':best.g.league;
    const starts=wrNum(perf.length,'start');
    deck.splice(1,0,{
      key:'mvp',label:'Top starter',title:'Your MVP',sub:(tied?'Joint leader':'Most points')+' · '+starts,
      value:fixed(total/100),lines:[player,`Best start   /   ${fixed(best.value)} in W${best.g.week}`],
      heading:`${player} carried the load.`,
      copy:`You got ${fixed(total/100)} points from ${starts}${played.size>1?' across both leagues':' in '+labels[format]}, ${tied?'tied for the most':'the most'} of any starter. That includes ${fixed(best.value)} against ${museumTeam(best.g.other)} in ${labels[best.g.league]} Week ${best.g.week}.`,
      links:[['#players/'+format+'/'+encodeURIComponent(p)+'/'+y+'/'+id,'Player log'],wrGameLink(best.g,id)]
    });
  }
  const series=new Map();
  for(const g of weeks){
    if(!series.has(g.other))series.set(g.other,[]);
    series.get(g.other).push(g);
  }
  const rival=[...series.values()].sort((a,b)=>b.length-a.length||Math.abs(sum(a,g=>g.delta))-Math.abs(sum(b,g=>g.delta)))[0];
  if(rival.length>1){
    const foe=rival[0].other,who=museumTeam(foe);
    const w=rival.filter(g=>g.delta>0).length,l=rival.filter(g=>g.delta<0).length;
    const x=sum(rival,g=>g.us),z=sum(rival,g=>g.them);
    const record=wl({w,l,t:rival.length-w-l});
    const formats=[...new Set(rival.map(g=>g.league))];
    const gap=sum(rival,g=>g.delta);
    const aggregate=gap===0?'You scored exactly the same number of points in total.':
      `${gap>0?'You outscored '+who:who+' outscored you'} by ${fixed(Math.abs(gap)/100)} points overall.`;
    deck.push({key:'rival',label:'Rivalry',title:`vs ${who}`,sub:wrNum(rival.length,'meeting'),value:record,
      heading:w===rival.length?'You had their number.':l===rival.length?'The one you couldn’t crack.':`You kept running into ${who}.`,
      copy:`You went ${record} against ${who}. ${aggregate} `+formats.map(f=>`${labels[f]} · ${rival.filter(g=>g.league===f).map(g=>'W'+g.week).join(' and ')}`).join(' / '),
      rival:foe,lines:['Total points',`${fixed(x)}   /   ${fixed(z)}`],
      links:[['#compare/'+id+'/'+foe+'/'+(formats.length===2?'both':formats[0]),'Head to head'],wrGameLink(rival.at(-1),id)]});
  }
  return deck;
}
function wrFinish(st,r){
  const {id,y}=st,l=r.league,label=labels[l];
  const titleGame=r.bracket?.winners?.find(g=>g.place===1&&[g.a,g.b].includes(id)&&g.winner&&Number.isFinite(g.x)&&Number.isFinite(g.y));
  const path=r.bracket?.winners?.some(g=>g.a===id||g.b===id)?'championship':
    r.bracket?.losers?.some(g=>g.a===id||g.b===id)?'consolation':'';
  const destination=path==='championship'?'Title bracket':path==='consolation'?(r.bracket.toilet?'Toilet bowl':'Consolation'):'Regular season';
  const swing=r.regularSeasonRank-r.place;
  let heading=`You finished No. ${r.place} in ${label}.`;
  let copy=`You went ${r.record} in the regular season, ranking No. ${r.regularSeasonRank} by record and No. ${r.rank} in points.`;
  const links=[['#museum/'+l+'/yearbook/'+y+'/'+id,'Yearbook']];
  if(path)links.unshift(['#playoffs/'+l+'/'+y+'/'+path,'Bracket']);
  if(r.live){
    heading=path?`${label} sent you to the ${destination.toLowerCase()}.`:`No. ${r.regularSeasonRank} in ${label}.`;
    if(path==='championship'&&r.regularSeasonRank>6){
      heading=`No. ${r.regularSeasonRank} and still in.`;
      copy+=` The ${label} bracket gave you a shot at the title.`;
    }else if(path==='consolation'&&r.regularSeasonRank===6){
      heading='Sixth wasn’t safe.';
      copy+=` The last ${label} playoff spot went to the points qualifier.`;
    }else if(path&&r.through===14){
      const side=path==='championship'?r.bracket.winners:r.bracket.losers;
      const game=side.find(g=>(g.a===id||g.b===id)&&!g.winner);
      const other=game&&(game.a===id?game.b:game.a);
      if(other)copy+=` Next up in Week ${game.week} you face ${museumTeam(other)}.`;
      else if(game?.round===2&&side.filter(g=>g.round===1).every(g=>g.a!==id&&g.b!==id))copy+=' You got a first-round bye.';
    }
  }else if(titleGame){
    const a=titleGame.a===id,opponent=a?titleGame.b:titleGame.a;
    heading=titleGame.winner===id?`${label} belongs to you.`:`One win from the ${label} title.`;
    copy=`After a ${r.record} regular season you ${titleGame.winner===id?'beat':'lost to'} ${museumTeam(opponent)} in the final, ${fixed(a?titleGame.x:titleGame.y)}–${fixed(a?titleGame.y:titleGame.x)}.`;
    links.unshift(wrGameLink({...titleGame,league:l,year:y},id));
  }else if(r.finalsMVP&&r.place===1)copy+=` Finals MVP honors went to ${r.finalsMVP}.`;
  else if(swing>0)heading=`Up ${wrNum(swing,'spot')} in ${label}.`;
  return {key:l,label,title:label,sub:r.live?'Regular season rank':'Final finish',value:'#'+(r.place||r.regularSeasonRank),
    lines:[r.live?destination:r.place===1?'Champion':r.teamName||'Final standings',`${r.record}   /   ${fixed(r.points)} PF`],
    heading,copy,links,medal:r.place===1};
}
function wrDeck(st){
  if(!st.rows.length)return [];
  const deck=[wrCover(st),...wrWeekly(st)];
  for(const r of st.rows){
    if(!r.weeks.length){
      const avg=sum(r.scores,v=>v)/r.scores.length;
      deck.push({key:'points-'+r.league,label:labels[r.league]+' PF',title:'The scoring race',sub:labels[r.league]+' · Regular season',
        value:fixed(r.points),lines:[`No. ${r.rank} of ${r.scores.length} in points`,`League average   /   ${fixed(avg)}`],
        heading:`No. ${r.rank} in ${labels[r.league]} scoring.`,
        copy:`${r.teamName||st.who} scored ${fixed(Math.abs(r.points-avg))} points ${r.points>=avg?'above':'below'} the average team across the regular season.`,
        links:[['#museum/'+r.league+'/yearbook/'+st.y+'/'+st.id,'Yearbook']],chart:r.scores,at:r.rank-1});
    }
  }
  return deck.concat(st.rows.map(r=>wrFinish(st,r)));
}

// The 4:5 artwork is also the export source. Keep every font, path and paint
// on the SVG so a saved edition never needs access to the rest of the site.
const wrPaper='#fff8e6';
function wrType(copy,x,y,size,color,width=520,align='middle',italic=false){
  const v=String(copy).toUpperCase();
  const units=[...v].reduce((n,c)=>n+(/[MW@%]/.test(c)?1:/[\s.I/·'’]/.test(c)?0.42:0.76),0);
  const fit=Math.min(size,Math.floor(width/Math.max(1,units)));
  return `<text x="${x}" y="${y}" font-size="${fit}" text-anchor="${align}" font-weight="900"${italic?' font-style="italic"':''} fill="${color}">${esc(v)}</text>`;
}
function wrDrawing(st,card,p){
  const {ink,trim,field}=p;
  const halo=`<circle cx="300" cy="311" r="103" fill="${ink}"/><circle cx="300" cy="311" r="93" stroke="${trim}" fill="none" stroke-width="3"/>`;
  if(card.key==='cover')return `<g transform="translate(137 184) rotate(-9 200 149) scale(.83)">${museumHelmet(st.id)}</g>`;
  if(card.chart){
    const dx=496/card.chart.length,max=Math.max(1,...card.chart);
    return `<path d="M49 397H551M49 322H551M49 247H551" stroke="${wrPaper}" stroke-opacity=".4" stroke-dasharray="4 5"/>
    ${card.chart.map((v,i)=>{
      const h=Math.max(2,150*v/max),x=52+i*dx;
      return `<rect x="${x+dx*.1}" y="${397-h}" width="${dx*.8}" height="${h}" fill="${i===card.at?trim:wrPaper}" opacity="${i===card.at?1:.77}"/>`+
        (i===card.at?`<g fill="${trim}">${museumStar(x+dx/2,377-h,14)}</g>`:'');
    }).join('')}`;
  }
  if(card.rival)return `<g transform="translate(28 231) rotate(-6 120 80) scale(.61)">${museumHelmet(st.id)}</g>
    <g transform="translate(329 231) rotate(6 120 80) scale(.61)">${museumHelmet(card.rival,true)}</g>
    <circle cx="300" cy="307" r="36" fill="${trim}" stroke="${ink}" stroke-width="5"/>${wrType('VS',298,317,30,ink,60,'middle',true)}`;
  if(card.key==='mvp')return `${halo}
    <g transform="translate(300 311) rotate(-19)" stroke="${ink}" stroke-width="6" stroke-linejoin="round">
      <path fill="${trim}" d="M-153 0Q0-147 153 0Q0 147-153 0Z"/>
      <path d="M-122 25Q0 115 122 25Q0 86-122 25" fill="${field}" opacity=".38" stroke="none"/>
      <path d="M-105-39Q-86 0-105 39M105-39Q86 0 105 39" stroke="${wrPaper}" stroke-width="14" fill="none"/>
      <path d="M-58 0H58M-42-16V16M-21-17V17M0-18V18M21-17V17M42-16V16" stroke-width="9" stroke-linecap="round"/>
    </g>`;
  return `${halo}<g fill="${trim}">${[140,460].map(x=>museumStar(x,311,22)).join('')}
    ${card.medal?'<path d="M245 270h110q-4 75-48 74v18h30v12h-74v-12h30v-18q-44 1-48-74M244 277h-24q4 46 44 48v-10q-25-2-32-28h12m112-10h24q-4 46-44 48v-10q25-2 32-28h-12"/>':museumStar(300,311,69)}</g>`;
}
function wrArt(st,card,index,count){
  const {field,ink,trim}=museumPalette(st.id);
  const cover=card.key==='cover',stripe=!card.chart;
  const badge=`${st.y}${st.y===2021?'*':''}   /   ${String(index+1).padStart(2,'0')} OF ${String(count).padStart(2,'0')}`;
  const desc=[st.who,st.y,'Jet Lag Wrapped',st.scope,st.status,card.title,card.sub,card.value,...card.lines].join(' · ');
  const weekly=['edge','mvp','peak','rival'].includes(card.key);
  const scope=weekly&&st.weeks.every(g=>g.league===st.weeks[0].league)?labels[st.weeks[0].league]:st.scope;
  const seasonStrip=[st.who,scope,st.live?st.status:'Final'].join('   /   ');
  return `<svg id="wr-art" xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 600 750" role="img" aria-label="${esc(desc)}" font-family="Arial,Helvetica,sans-serif">
  <title>${esc(desc)}</title>
  <defs>
    <pattern id="wr-grain" patternUnits="userSpaceOnUse" width="9" height="9"><circle cx="3" cy="3" r="1.8" fill="${ink}"/></pattern>
    <linearGradient id="wr-sky" x1="0" y1="0" x2=".2" y2="1"><stop stop-color="${ink}"/><stop offset=".64" stop-color="${field}"/><stop offset="1" stop-color="${ink}"/></linearGradient>
  </defs>
  <rect width="600" height="750" fill="${ink}"/>
  <path d="M0 70H600V440L0 538Z" fill="url(#wr-sky)"/>
  ${stripe?`<path d="M0 355 600 208V290L0 437Z" fill="${trim}"/>
    <path d="M0 445 600 298v15L0 460ZM0 328 600 181v10L0 338Z" fill="${wrPaper}"/>`:''}
  <path d="M0 275 600 152v272L0 541Z" fill="url(#wr-grain)" opacity=".36"/>
  <path d="M0 469 600 394V750H0Z" fill="${ink}"/>
  <path d="M0 64H600M0 681H600" stroke="${trim}" stroke-width="3"/>
  <g transform="translate(25 19) scale(.78)" fill="${trim}"><path d="M1 10h21l-5 4H6zm6 9h8l-2 4h-2zM15 31c0-15 16-32 37-27 2 17-17 34-37 27Z"/><path d="M20 26 46 9M28 16l5 7m1-11 5 7m0-10 5 7" stroke="${ink}" stroke-width="2.2"/></g>
  ${wrType('Jet Lag Wrapped',78,44,24,wrPaper,280,'start',true)}
  ${wrType(badge,573,43,21,trim,200,'end')}
  ${wrType(card.title,294,cover?164:148,cover?103:77,wrPaper,516,'middle',true)}
  ${!cover?wrType(card.sub,300,190,25,wrPaper):''}
  ${wrDrawing(st,card,museumPalette(st.id))}
  ${wrType(card.value,295,cover?528:532,cover?119:111,trim,500,'middle',true)}
  ${cover?wrType(card.sub,300,561,21,wrPaper):''}
  ${card.lines.map((v,i)=>wrType(v,300,(card.lines.length===1?628:(cover?609:601))+i*44,cover?28:i===0?37:30,wrPaper,512)).join('')}
  ${wrType(seasonStrip,300,724,23,trim,540)}
  </svg>`;
}
function wrNotes(st){
  const notes=['Regular-season records and points come from the standings. Weekly stories use official game scores. Each league counts separately.'];
  if(st.live)notes.unshift('Season in progress. Ranks show the regular season. Bracket entries follow the published matchups.');
  const missing=st.rows.filter(r=>!r.weeks.length);
  if(missing.length)notes.push(`Only season totals are available for ${missing.map(r=>labels[r.league]).join(' and ')}.`);
  if(st.weeks.length){
    const starts=st.weeks.filter(g=>weekBox(g.league,g.year,g.week,st.id).length);
    if(starts.length)notes.push('MVP counts actual points from recorded starts. A player starting in both leagues gets credit for both games.');
    if(starts.length<st.weeks.length)notes.push('Some starting lineups are unavailable.');
  }
  if(st.rows.some(r=>r.weeks.length&&Math.abs(sum(r.weeks,g=>g.us)-r.points)>.005)){
    notes.push('The recorded season total differs from the weekly scores. Both are shown as published.');
  }
  if(st.y===2021)notes.push('* The original record marks this season with an asterisk.');
  return `<div class="wr-notes"><small>${notes.join(' ')} <a href="#about">Data notes</a></small>${review(st.rows)}</div>`;
}
function wrRibbon(st){
  if(!st.weeks.length)return '';
  return `<div class="wr-ribbon">${st.rows.filter(r=>r.weeks.length).map(r=>`<div><b>${labels[r.league]}</b>
    <div>${r.weeks.map(g=>{
      const label=`${labels[g.league]} · Week ${g.week} vs ${museumTeam(g.other)} · ${g.result} ${wrScore(g)}`;
      return `<a class="wr-${g.result}" title="${esc(label)}" aria-label="${esc(label)}" href="${wrGameLink(g,st.id)[0]}">${g.result}</a>`;
    }).join('')}</div></div>`).join('')}<small>Week by week · Select a result for the box score</small></div>`;
}
function wrPage(st,deck,index){
  const card=deck[index];
  const art=wrArt(st,card,index,deck.length);
  const key=`Jet-Lag-Wrapped-${st.y}-${st.id}-${st.f}-${card.key}`;
  return {art,key,body:`${kicker(`${esc(st.who)} &nbsp; / &nbsp; ${esc(card.label)} &nbsp; · &nbsp; ${index+1} of ${deck.length}`)}
    <h2>${esc(card.heading)}</h2><p>${esc(card.copy)}</p>
    ${index===0?wrRibbon(st):''}
    <div class="wr-links">${card.links.map(([url,label])=>`<a href="${esc(url)}">${esc(label)} ↗</a>`).join('')}</div>`};
}
function wrappedView(f,y,z,q){
  const st=wrState(f,y,z),deck=wrDeck(st);
  const controls=`<div class="wr-controls">${choose('Owner','wr-owner',st.owners,st.id)}
    ${choose('Season','wr-year',st.options,st.y)}${choose('League','wr-league',[['both','Both'],...formats.map(l=>[l,labels[l]])],st.f)}</div>`;
  const head=`<div class="wr-head">${title('THIS LEAGUE. &nbsp; / &nbsp; Season stories','Jet Lag Wrapped')}${controls}</div>`;
  if(!deck.length)return head+empty(st.id&&st.y?`No season recorded for ${name(st.id)} in ${st.y} ${st.f==='both'?'in either league':labels[st.f]}. Choose another season, league or owner.`:'No editions available.');
  const index=Math.max(0,deck.findIndex(c=>c.key===q));
  const page=wrPage(st,deck,index),palette=museumPalette(st.id);
  return `${head}<section class="wr-show box" style="--wr-ink:${palette.ink};--wr-field:${palette.field};--wr-trim:${palette.trim}" aria-label="Season cards" aria-roledescription="carousel" id="wr-show">
    <div class="wr-studio">
      <div id="wr-proof" class="wr-proof">${page.art}</div>
      <div class="wr-travel"><button type="button" id="wr-back" aria-label="Previous card">←</button>
        <div class="wr-progress">${deck.map((c,i)=>`<button type="button" data-wr="${i}" aria-label="Card ${i+1} · ${esc(c.label)}" aria-current="${i===index}"></button>`).join('')}</div>
        <button type="button" id="wr-next" aria-label="Next card">→</button></div>
    </div>
    <div class="wr-side">
      <div class="wr-status">${st.y} &nbsp; / &nbsp; ${st.scope} &nbsp; / &nbsp; ${st.live?'In progress · ':''}${st.status}</div>
      <div class="wr-copy" id="wr-copy" aria-live="polite" aria-atomic="true">${page.body}</div>
      <div class="wr-actions">
        <button type="button" id="wr-png" data-file="${page.key}">Save PNG ↓</button>
        <a id="wr-svg" download="${page.key}.svg" href="data:image/svg+xml;charset=utf-8,${esc(encodeURIComponent(page.art))}">Save SVG</a>
        <button type="button" id="wr-print">Print</button>
        <button type="button" id="wr-share">Copy link</button>
      </div>
      <small id="wr-note" role="status">PNG · 1,080 × 1,350 px &nbsp; / &nbsp; SVG · Vector artwork</small>
    </div>
    <div class="wr-contents" role="group" aria-label="Jump to a card">${deck.map((c,i)=>`<button type="button" data-wr="${i}" aria-current="${i===index}"><span>${String(i+1).padStart(2,'0')}</span> ${esc(c.label)}</button>`).join('')}</div>
  </section>${wrNotes(st)}`;
}
function wrPng(){
  const button=$('wr-png'),note=$('wr-note'),art=$('wr-art'),src=$('wr-svg')?.href;
  if(!button||!note||!art||!src)return;
  const filename=button.dataset.file+'.png',label=art.getAttribute('aria-label');
  const fail=()=>{note.textContent='PNG unavailable in this browser. Save SVG for the full artwork.';button.disabled=false;};
  try{
    const image=new Image();
    image.onerror=fail;
    image.onload=()=>{
      try{
        button.disabled=false;
        if(art!==$('wr-art'))return;
        const canvas=document.createElement('canvas');
        canvas.width=1080;canvas.height=1350;
        canvas.getContext('2d').drawImage(image,0,0,1080,1350);
        wkOpenCard(canvas.toDataURL('image/png'),filename,label);
        note.textContent='PNG ready · 1,080 × 1,350 px';
      }catch{fail();}
    };
    button.disabled=true;
    image.src=src;
  }catch{fail();}
}
function bindWrapped(f,y,z,q){
  if(typeof document==='undefined')return;
  const league=$('wr-league'),who=$('wr-owner'),yr=$('wr-year');
  if(league&&who&&yr)league.onchange=who.onchange=yr.onchange=()=>{
    location.hash='wrapped/'+[league.value,yr.value,who.value].map(encodeURIComponent).join('/');
  };
  const root=$('wr-show'),proof=$('wr-proof'),text=$('wr-copy'),note=$('wr-note'),svg=$('wr-svg'),png=$('wr-png');
  if(!root||!proof||!text||!note||!svg||!png)return;
  const st=wrState(f,y,z),deck=wrDeck(st);
  if(!deck.length)return;
  let index=Math.max(0,deck.findIndex(c=>c.key===q));
  const hash=()=>`#wrapped/${st.f}/${st.y}/${st.id}/${deck[index].key}`;
  const show=number=>{
    if(!Number.isInteger(number))return;
    index=(number+deck.length)%deck.length;
    const page=wrPage(st,deck,index);
    proof.innerHTML=page.art;text.innerHTML=page.body;
    svg.href='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(page.art);
    svg.download=page.key+'.svg';png.dataset.file=page.key;
    note.textContent='PNG · 1,080 × 1,350 px  /  SVG · Vector artwork';
    root.querySelectorAll('[data-wr]').forEach(btn=>btn.setAttribute('aria-current',String(Number(btn.dataset.wr)===index)));
    try{history.replaceState(history.state,'',hash());}catch{/* Offline copies may be read-only. */}
  };
  root.querySelectorAll('[data-wr]').forEach(btn=>{btn.onclick=()=>show(Number(btn.dataset.wr));});
  if($('wr-next'))$('wr-next').onclick=()=>show(index+1);
  if($('wr-back'))$('wr-back').onclick=()=>show(index-1);
  root.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.target.tagName==='TEXTAREA')return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();show(index+(e.key==='ArrowRight'?1:-1));
    }
  };
  let start;
  proof.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null;};
  proof.ontouchend=e=>{
    if(!start)return;
    const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
    start=null;
    if(Math.abs(dx)>Math.max(45,Math.abs(dy)*1.6))show(index+(dx<0?1:-1));
  };
  if($('wr-print'))$('wr-print').onclick=()=>window.print();
  png.onclick=wrPng;
  if($('wr-share'))$('wr-share').onclick=async()=>{
    const link=(/^https?:/.test(location.protocol)?location.href.split('#')[0]:'https://jetlagspreadsheet.com/')+hash();
    try{
      await navigator.clipboard.writeText(link);
      note.textContent='Link to this card copied.';
    }catch{
      note.innerHTML='<label>Copy this card link<textarea rows="3" readonly></textarea></label>';
      const field=note.querySelector('textarea');
      field.value=link;field.select();
    }
  };
}
