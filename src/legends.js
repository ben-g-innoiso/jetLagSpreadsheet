'use strict';

// An inclusive season cutoff applies to every list and the underlying rankings.
const legendsModes={
  lineup:['Lineups','All-time starting lineups'],
  uncrowned:['Uncrowned','The best teams without a title'],
  runs:['Title runs','Most dominant title runs'],
  rivalries:['Rivalries','All-time rivalry rankings'],
  records:['Record watch','Records within striking distance']
};
function legendsState(format,mode,z,q){
  const f=formats.includes(format)?format:'both';
  const tab=Object.hasOwn(legendsModes,mode)?mode:'lineup';
  const years=[...new Set([...completed,...snapshots].map(s=>s.year))].sort((a,b)=>b-a);
  const y=years.find(n=>String(n)===String(z))||years[0];
  const leagues=formats.filter(l=>f==='both'||l===f);
  const ids=new Set();
  const sources=tab==='lineup'?bxData().seasons:tab==='runs'?postseason.seasons:
    tab==='rivalries'?snapshots:[...completed,...current.seasons];
  for(const s of sources.filter(s=>s.year<=y&&inFormat(s,f))){
    if(tab==='lineup')for(const wk of s.weeks)Object.keys(wk).forEach(id=>ids.add(id));
    else if(tab==='runs'){
      const champ=s.winners.find(g=>g.place===1)?.winner;
      if(champ)ids.add(champ);
    }else if(tab==='rivalries')for(const [,a,b] of s.games){ids.add(a);ids.add(b);}
    else if(s.results)for(const r of s.results)ids.add(r.teamId);
    else if(tab==='records')for(const r of s.standings)ids.add(r.id);
  }
  const id=teams.some(t=>t.id===q)?q:tab==='lineup'?(ids.has('bennyg')?'bennyg':[...ids][0]||'bennyg'):'all';
  if(id!=='all')ids.add(id);
  const choices=museumOptions(ids);
  if(tab!=='lineup')choices.unshift(['all','All owners']);
  return {f,tab,y,id,leagues,choices,years};
}
function legendsColor(id){
  const {field,ink,trim}=museumPalette(id);
  return `--lg-field:${field};--lg-trim:${trim};--lg-ink:${ink}`;
}
function legendsBar(value,max){
  return `<span class="lg-bar" aria-hidden="true"><i style="width:${Math.min(100,Math.max(0,100*value/(max||1)))}%"></i></span>`;
}
function legendsRank(rows,compare){
  let rank=0;
  return rows.sort(compare).map((r,i)=>{
    if(!i||compare(r,rows[i-1])!==0)rank=i+1;
    return {...r,rank};
  });
}
function legendsList(rows,render,none,limit=8){
  if(!rows.length)return empty(none);
  const draw=items=>'<div class="lg-grid">'+items.map(render).join('')+'</div>';
  return draw(rows.slice(0,limit))+(rows.length>limit?`<details class="lg-rest"><summary>Show ${rows.length-limit} more</summary>${draw(rows.slice(limit))}</details>`:'');
}
function legendsCoverage(rows){
  return formats.flatMap(l=>{
    const ys=rows.filter(s=>s.league===l).map(s=>s.year);
    return ys.length?[labels[l]+' '+Math.min(...ys)+(Math.min(...ys)!==Math.max(...ys)?'–'+Math.max(...ys):'')]:[];
  }).join(' · ');
}

// The latest lineup template in each format sets the slots. A historical
// starter keeps the original slot exception only if that slot still exists.
function legendsLineups(league,y){
  const seasons=bxData().seasons.filter(s=>s.league===league&&s.year<=y&&s.weeks.length).sort((a,b)=>b.year-a.year);
  if(!seasons.length)return [];
  const slots=seasons[0].slots,db=new Map();
  for(const s of seasons)s.weeks.forEach((week,i)=>{
    for(const game of bxGames(s,i+1)){
      for(const id of [game.a,game.b]){
        const row=week[id];
        if(!row)continue;
        if(!db.has(id))db.set(id,{id,slots,peaks:new Map(),games:0,best:null,from:s.year});
        const team=db.get(id);
        team.from=Math.min(team.from,s.year);
        team.games++;
        const starters=row.slice(0,s.slots.length);
        const total=sum(starters,v=>Math.round(v[1]*100));
        const ref={year:s.year,league,week:i+1,opp:id===game.a?game.b:game.a};
        if(!team.best||team.best.cents<total)team.best={...ref,cents:total};
        starters.forEach(([pid,score],j)=>{
          const player=bxData().players[pid];
          if(pid==='0'||!player||!Number.isFinite(score))return;
          const cents=Math.round(score*100),prior=team.peaks.get(pid);
          if(prior&&prior.cents>=cents)return;
          const slot=s.slots[j],index=slots[j]===slot?j:slots.indexOf(slot);
          team.peaks.set(pid,{...ref,id:pid,cents,pos:player[1],slot,index});
        });
      }
    }
  });
  const teamsWithLineups=[];
  for(const team of db.values()){
    const peaks=[...team.peaks.values()].sort((a,b)=>b.cents-a.cents);
    const starters=bxSeat(slots,peaks);
    if(starters)teamsWithLineups.push({...team,starters,total:sum(starters,p=>p.cents)});
  }
  return legendsRank(teamsWithLineups,(a,b)=>b.total-a.total);
}
function legendsRoster(l,{id,y,f}){
  const board=legendsLineups(l,y),team=board.find(t=>t.id===id);
  const link=t=>`#legends/${f}/lineup/${y}/${t.id}`;
  const leaders=board.length?`<details class="lg-leaders"><summary>${labels[l]} lineup rankings · ${board.length} owners</summary>
    ${board.map(t=>`<a href="${link(t)}" style="${legendsColor(t.id)}"${t.id===id?' aria-current="true"':''}><span>#${t.rank} &nbsp; ${name(t.id)}</span>${legendsBar(t.total,board[0].total)}<b>${fixed(t.total/100)}</b></a>`).join('')}</details>`:'';
  if(!team){
    const years=bxData().seasons.filter(s=>s.league===l&&s.weeks.length).map(s=>s.year);
    const note=years.length&&y<Math.min(...years)?' Box scores begin in '+Math.min(...years)+'.':'';
    return `<article class="box lg-card"><h2>${labels[l]}</h2><p>No complete lineup for ${name(id)} through ${y}.${note}</p>${leaders}</article>`;
  }
  const {slots,starters,best}=team;
  const max=Math.max(...starters.map(p=>p.cents));
  const rows=starters.map((p,i)=>`<li>
      <b class="lg-slot">${esc(bxSlot(slots[i]))}</b>
      <div><a href="#players/${l}/${encodeURIComponent(p.id)}/${p.year}/${id}">${esc(playerName(p.id))}</a>
      <small>${esc(p.pos)} · Started at ${esc(bxSlot(p.slot))}</small></div>
      <a class="lg-source" href="${museumGame(p,p.week,id)}">${p.year} W${p.week}<small>vs ${name(p.opp)}</small></a>
      <strong>${fixed(p.cents/100)}${legendsBar(p.cents,max)}</strong></li>`).join('');
  return `<article class="box lg-roster" style="${legendsColor(id)}">
    <div class="lg-banner"><svg viewBox="-5 -5 410 315" aria-hidden="true">${museumHelmet(id)}</svg>
    <div>${kicker(labels[l]+' · #'+team.rank+' of '+board.length)}<h2>${name(id)}</h2></div>
    <div><strong>${fixed(team.total/100)}</strong><span>Lineup total</span></div></div>
    <p>${team.games} games since ${team.from} · Best single week
      <a href="${museumGame(best,best.week,id)}">${fixed(best.cents/100)} in ${best.year} W${best.week}</a></p>
    <ul>${rows}</ul>${leaders}</article>`;
}
function legendsLineupPage(state){
  return '<p class="lg-intro">We built the highest-scoring legal lineup from each player’s best start for this owner, playoffs and Toilet Bowl included. Each player appears once per league. We use the latest slots through the selected year and player points before team adjustments. SF means superflex.</p>'+
    '<div class="lg-grid">'+state.leagues.map(l=>legendsRoster(l,state)).join('')+'</div>';
}

function legendsTitleGame(g){return !g.place||g.place===1;}
function legendsSettled(g){
  return g.a&&g.b&&g.a!==g.b&&(g.winner===g.a||g.winner===g.b)&&Number.isFinite(g.x)&&Number.isFinite(g.y);
}
function legendsFrom(g,id){
  const [opp,scored,allowed]=g.a===id?[g.b,g.x,g.y]:[g.a,g.y,g.x];
  return {...g,opp,scored,allowed,margin:Math.round(scored*100)-Math.round(allowed*100)};
}
function legendsUncrowned(f,y){
  const rows=[];
  for(const s of completed.filter(s=>s.year<=y&&inFormat(s,f))){
    const winner=s.results.find(r=>r.place===1);
    if(!winner)continue;
    const bracket=postseason.seasons.find(p=>p.league===s.league&&p.year===s.year);
    const mean=sum(s.results,r=>r.points)/s.results.length;
    for(const r of s.results){
      const id=r.teamId,n=r.wins+r.losses+(r.ties||0);
      if(!n||!mean||!r.place||id===winner.teamId)continue;
      const loss=bracket?.winners.find(g=>legendsTitleGame(g)&&legendsSettled(g)&&[g.a,g.b].includes(id)&&g.winner!==id);
      rows.push({...r,id,year:s.year,league:s.league,rate:(r.wins+(r.ties||0)/2)/n,edge:r.points/mean-1,
        loss:loss&&legendsFrom(loss,id)});
    }
  }
  return legendsRank(rows,(a,b)=>b.rate-a.rate||b.edge-a.edge);
}
function legendsUncrownedPage({f,y,id}){
  const rows=legendsUncrowned(f,y).filter(r=>id==='all'||r.id===id);
  return '<p class="lg-intro">We rank teams that fell short of the title by regular-season win percentage, then by points relative to their league’s season average. Only completed seasons qualify. An owner can have a ring from another year.</p>'+
    legendsList(rows,r=>{
      const g=r.loss;
      const exit=g?`<a href="${museumGame(r,g.week,r.id)}">${g.place===1?'Final':'Week '+g.week} · Lost to ${name(g.opp)} ${fixed(g.scored)}–${fixed(g.allowed)}</a>`:'';
      return `<article class="box lg-card" style="${legendsColor(r.id)}">
        <div class="lg-head"><b>#${r.rank}</b><div>${kicker(season(r))}<h2>${owner(r.id,r.league)}</h2></div><strong>${wl({w:r.wins,l:r.losses,t:r.ties})}</strong></div>
        <h3>${esc(r.teamName||'Team name unavailable')}</h3>
        <p>${fixed(r.points)} points · ${(Math.abs(r.edge)*100).toFixed(1)}% ${r.edge<0?'below':'above'} league average</p>
        <p><a href="${museumUrl(r,r.id)}">Regular season #${r.regularSeasonRank} → Final #${r.place}</a></p>
        ${exit}</article>`;
    },'No team matches these filters in a completed season.');
}

function legendsRuns(f,y){
  const rows=[];
  for(const s of postseason.seasons.filter(s=>s.year<=y&&inFormat(s,f))){
    const final=s.winners.find(g=>g.place===1&&legendsSettled(g));
    if(!final)continue;
    const id=final.winner;
    const path=s.winners.filter(g=>legendsTitleGame(g)&&[g.a,g.b].includes(id)).sort((a,b)=>a.round-b.round);
    if(path.length<2||path.some((g,i)=>!legendsSettled(g)||g.winner!==id||g.round!==final.round-path.length+i+1))continue;
    const wins=path.map(g=>legendsFrom(g,id));
    rows.push({id,year:s.year,league:s.league,wins,avg:sum(wins,g=>g.margin)/wins.length});
  }
  return legendsRank(rows,(a,b)=>b.avg-a.avg);
}
function legendsRunsPage({f,y,id}){
  const all=legendsRuns(f,y),rows=all.filter(r=>id==='all'||r.id===id);
  const max=Math.max(1,...all.flatMap(r=>r.wins.map(g=>g.margin)));
  return `<p class="lg-intro">Champions rank by average margin of victory on the way to the title. We need scores for the full run and skip byes and placement games. ${legendsCoverage(all)}</p>`+
    legendsList(rows,r=>`<article class="box lg-card" style="${legendsColor(r.id)}">
      <div class="lg-head"><b>#${r.rank}</b><div>${kicker(season(r))}<h2>${owner(r.id,r.league)}</h2></div><strong>${signed(r.avg/100)}<small>per win</small></strong></div>
      <div class="lg-path">${r.wins.map(g=>`<a href="${museumGame(r,g.week,r.id)}">
        <span>${g.place===1?'Final':'W'+g.week} · ${name(g.opp)}<small>${fixed(g.scored)}–${fixed(g.allowed)}</small></span>
        ${legendsBar(g.margin,max)}<b>${signed(g.margin/100)}</b></a>`).join('')}</div>
      <a href="${museumBracket(r)}">Full bracket →</a></article>`,'No complete title run matches this selection.');
}

function legendsRivals(f,y){
  const pairs=new Map();
  const post=postseason.seasons.flatMap(s=>s.winners.filter(legendsSettled).map(g=>({...g,year:s.year,league:s.league})));
  for(const g of [...games,...post].filter(g=>g.year<=y&&inFormat(g,f))){
    const [a,b]=[g.a,g.b].sort(),key=a+'/'+b;
    if(!pairs.has(key))pairs.set(key,{a,b,log:[]});
    const entry=legendsFrom(g,a);
    const winner=g.winner||(entry.margin===0?null:entry.margin>0?a:b);
    pairs.get(key).log.push({...entry,winner});
  }
  const rows=[];
  for(const {a,b,log} of pairs.values()){
    if(log.length<2)continue;
    log.sort((p,q)=>p.year-q.year||p.week-q.week||p.league.localeCompare(q.league));
    const w=log.filter(g=>g.winner===a).length,l=log.filter(g=>g.winner===b).length,t=log.length-w-l;
    const close=log.filter(g=>Math.abs(g.margin)<=500).length;
    const closest=log.reduce((x,z)=>Math.abs(x.margin)<=Math.abs(z.margin)?x:z);
    rows.push({a,b,log,w,l,t,close,closest,exchanged:log.length-Math.abs(w-l),avg:sum(log,g=>Math.abs(g.margin))/log.length});
  }
  return legendsRank(rows,(a,b)=>b.exchanged-a.exchanged||b.close-a.close||a.avg-b.avg);
}
function legendsRivalsPage({f,y,id}){
  const rows=legendsRivals(f,y).filter(r=>id==='all'||[r.a,r.b].includes(id));
  const coverage=legendsCoverage(snapshots.filter(s=>s.year<=y&&inFormat(s,f)));
  return `<p class="lg-intro">Long, even series rank highest. We subtract the gap in wins from total meetings, including championship-bracket placement games. Ties go to more finishes within five points, then the smaller average margin. Select a block for the box score, oldest first. ${coverage}</p>`+
    legendsList(rows,r=>{
      const g=r.closest;
      return `<article class="box lg-card lg-rivals">
        ${kicker('#'+r.rank+' · '+r.exchanged+' rivalry points · '+r.close+' within five')}
        <div class="lg-pair"><h2 style="${legendsColor(r.a)}">${owner(r.a,f)}</h2>
        <strong>${wl(r)}</strong><h2 style="${legendsColor(r.b)}">${owner(r.b,f)}</h2></div>
        <div class="lg-tape">${r.log.map(v=>{
          const label=season(v)+' W'+v.week+' · '+name(r.a)+' '+fixed(v.scored)+' · '+name(r.b)+' '+fixed(v.allowed);
          return `<a href="${museumGame(v,v.week,r.a)}" title="${label}" aria-label="${label}" style="${legendsColor(v.winner)}">${v.winner===r.a?'1':v.winner===r.b?'2':'T'}</a>`;
        }).join('')}</div>
        <small>1 · ${name(r.a)} &nbsp; 2 · ${name(r.b)}${r.t?' &nbsp; T · Tie':''} &nbsp; · &nbsp; ${fixed(r.avg/100)} avg margin</small>
        <p><a href="${museumGame(g,g.week,r.a)}">Closest · ${season(g)} W${g.week} · ${fixed(g.scored)}–${fixed(g.allowed)}</a></p>
        <a href="#compare/${r.a}/${r.b}/${f}/all">Full series →</a></article>`;
    },'No pair has two recorded meetings in this selection.');
}

// Use the named participants in the actual title bracket, including overrides.
// A confirmed loss ends the path even if a placement game is still pending.
function legendsRemaining(bracket,id){
  if(!bracket)return 0;
  const games=bracket.winners.filter(legendsTitleGame);
  const final=games.find(g=>g.place===1);
  const path=games.filter(g=>g.a===id||g.b===id).sort((a,b)=>b.round-a.round);
  const last=path[0];
  if(!final||final.winner||!last||last.winner&&last.winner!==id)return 0;
  return final.round-last.round+(last.winner?0:1);
}
function legendsWatch(l,y){
  const table=new Map();
  const ensure=id=>{
    if(!table.has(id))table.set(id,{id,wins:0,rings:0,finals:0,scoring:0,knockout:0});
    return table.get(id);
  };
  const books=museumBooks(l).filter(s=>s.year<=y);
  const brackets=postseason.seasons.filter(s=>s.league===l&&s.year<=y);
  const currentBracket=brackets.find(s=>s.year===y);
  const activeIds=new Set();
  for(const s of books){
    const final=brackets.find(v=>s.year===v.year)?.winners.find(g=>g.place===1&&legendsSettled(g));
    const top=Math.max(...s.results.map(r=>r.points));
    for(const r of s.results){
      const t=ensure(r.teamId);
      if(s.year===y)activeIds.add(t.id);
      t.wins+=r.wins;
      if(!s.live||s.through>=14)t.scoring+=Number(r.points===top);
      t.rings+=Number(final?final.winner===t.id:r.place===1);
      t.finals+=Number(final?[final.a,final.b].includes(t.id):r.place===1||r.place===2);
    }
  }
  for(const s of brackets)for(const g of s.winners){
    if(legendsTitleGame(g)&&legendsSettled(g))ensure(g.winner).knockout++;
  }
  const archive=[...table.values()];
  const currentSeason=books.find(s=>s.year===y);
  const left=currentSeason?.live?Math.max(0,14-currentSeason.through):0;
  const categories=[
    ['rings','League titles',1],
    ['finals','Finals appearances',1],
    ['knockout','Playoff wins',2],
    ['wins','Regular-season wins',3],
    ['scoring','Seasons leading in points',1]
  ];
  return categories.map(([key,label,limit])=>{
    const max=Math.max(0,...archive.map(t=>t[key]));
    const leaders=archive.filter(t=>t[key]===max).map(t=>t.id);
    const chasers=archive.filter(t=>activeIds.has(t.id)&&t[key]<max&&t[key]>0&&max-t[key]<=limit)
      .map(t=>{
        const remaining=legendsRemaining(currentBracket,t.id),gap=max-t[key];
        const reachable=key==='wins'?gap<=left:key==='knockout'?gap<=remaining:
          key==='rings'||key==='finals'?remaining>0:false;
        return {id:t.id,value:t[key],gap,reachable};
      }).sort((a,b)=>Number(b.reachable)-Number(a.reachable)||a.gap-b.gap);
    const source=key==='knockout'?brackets:books;
    return {key,label,max,leaders,chasers,from:source.length?Math.min(...source.map(s=>s.year)):y};
  }).filter(c=>c.max>0);
}
function legendsRecordsPage({leagues,y,id}){
  return `<p class="lg-intro">These ${y} owners are within three regular-season wins, two playoff wins or one other honor of a career record. We skip zero totals and placement games. “In reach” means the owner could tie the current mark in the games left this season.</p>`+
    leagues.map(l=>{
      const rows=legendsWatch(l,y).filter(r=>id==='all'||r.leaders.includes(id)||r.chasers.some(t=>t.id===id));
      return section(labels[l],`history/${l}`,'Season history →')+legendsList(rows,r=>{
        const chasers=r.chasers.filter(t=>id==='all'||r.leaders.includes(id)||t.id===id);
        return `<article class="box lg-card" style="${legendsColor(r.leaders[0])}">
          ${kicker(labels[l]+' · Since '+r.from)}
          <div class="lg-record"><h3>${r.label}</h3><strong>${r.max}</strong></div>
          <p>Held by ${r.leaders.map(v=>owner(v,l)).join(', ')}</p>
          ${chasers.length?chasers.map(t=>`<div class="lg-chaser" style="${legendsColor(t.id)}">
            <span>${owner(t.id,l)} · ${t.value}</span>${legendsBar(t.value,r.max)}
            <b>${t.gap} to tie${t.reachable?(r.key==='wins'?'<small>In reach</small>':`<small><a href="#playoffs/${l}/${y}/championship">In reach →</a></small>`):''}</b></div>`).join(''):'<small>No other owner in range.</small>'}
        </article>`;
      },'No record holder or close challenger matches this selection.');
    }).join('');
}

function legendsView(format,mode,z,q){
  const state=legendsState(format,mode,z,q);
  const {f,tab,y,id,years,choices}=state;
  const render={lineup:legendsLineupPage,uncrowned:legendsUncrownedPage,runs:legendsRunsPage,rivalries:legendsRivalsPage,records:legendsRecordsPage};
  const nav=Object.entries(legendsModes).map(([key,[label]])=>{
    const target=tab==='lineup'&&key!==tab?'all':id;
    return `<a href="#legends/${f}/${key}/${y}/${target}"${key===tab?' aria-current="page"':''}>${label}</a>`;
  }).join('');
  return `<div class="lg-wrap">${title('League legends · Through '+y,legendsModes[tab][1])}
    <div class="lg-tabs">${nav}</div><div class="lg-controls">
    ${formatTabs('legends',f,'/'+tab+'/'+y+'/'+id)}
    ${choose('Through season','lgYear',years.map(v=>[v,v]),y)}
    ${choose('Owner','lgOwner',choices,id)}</div>
    ${render[tab](state)}
    <div class="jumpLinks"><a href="#museum/${f}/yearbook/${y}/${id}">Yearbooks →</a>
    <a href="#records/${f}">Regular-season records →</a><a href="#about">Data notes →</a></div></div>`;
}
function bindLegends(format,mode,z,q){
  const yearBox=$('lgYear'),who=$('lgOwner');
  if(!yearBox||!who)return;
  yearBox.onchange=who.onchange=()=>{
    const {f,tab,y,id}=legendsState(format,mode,yearBox.value,who.value);
    location.hash=`#legends/${f}/${tab}/${y}/${id}`;
  };
}
