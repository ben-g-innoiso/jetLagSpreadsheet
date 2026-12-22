'use strict';

// The scorebook is read-only. Hypothetical picks live inside one mounted bracket.
function poSeasons(){
  return typeof postseason==='undefined'?[]:postseason?.seasons||[];
}
function poFinal(g){
  return g.a && g.b && g.a!==g.b && [g.a,g.b].includes(g.winner);
}
function playoffGames(){
  return poSeasons().flatMap(s=>(s.winners||[])
    .filter(g=>poFinal(g)&&Number.isFinite(g.x)&&Number.isFinite(g.y))
    .map(g=>({...g,league:s.league,year:s.year})));
}
function poRank(s,id){
  const history=completed.find(c=>c.year===s.year&&c.league===s.league);
  return history?.results.find(r=>r.teamId===id)?.regularSeasonRank ||
    (s.seeds||[]).indexOf(id)+1 ||
    current.seasons.find(c=>c.year===s.year&&c.league===s.league)?.standings.find(r=>r.id===id)?.rank;
}
function poRivalry(a,b,l){
  if(!valid(a)||!valid(b)||a===b)return '';
  const past=pair(a,b,l);
  const wins=past.filter(g=>g.x>g.y).length;
  const losses=past.filter(g=>g.x<g.y).length;
  const ties=past.length-wins-losses;
  const record=past.length?`${name(a)} ${wl({w:wins,l:losses,t:ties})}`:'Compare owners';
  return `<a class="po-rival" href="#compare/${a}/${b}/${l}" aria-label="Compare ${name(a)} and ${name(b)} in ${labels[l]}">${record} <span aria-hidden="true">→</span></a>`;
}
// Illustrative six-team, fixed bracket only when no official matchups are available.
function poMock(standings,side){
  const ids=standings.slice().sort((a,b)=>a.rank-b.rank).map(r=>r.id).slice(side==='winners'?0:6);
  if(ids.length!==6)return [];
  const [one,two,three,four,five,six]=ids;
  return [
    {match:1,round:1,a:four,b:five},{match:2,round:1,a:three,b:six},
    {match:3,round:2,a:one,fromB:'W1'},{match:4,round:2,a:two,fromB:'W2'},
    {match:5,round:3,fromA:'W3',fromB:'W4'}
  ];
}
function poResolve(games,picks){
  const results=new Map();
  const source=key=>{
    const previous=key&&results.get(Number(key.slice(1)));
    if(!previous?.decided)return null;
    if(key[0]==='W')return previous.decided;
    return previous.decided===previous.a?previous.b:previous.a;
  };
  for(const g of games.slice().sort((a,b)=>a.round-b.round||a.match-b.match)){
    const a=g.a||source(g.fromA), b=g.b||source(g.fromB);
    const pick=picks.get(g.match);
    // Discard a downstream pick if either of its opponents changed.
    if(pick&&(pick.a!==a||pick.b!==b))picks.delete(g.match);
    const final=poFinal(g);
    const decided=final?g.winner:picks.get(g.match)?.winner;
    results.set(g.match,{...g,a,b,final,decided});
  }
  return Array.from(results.values());
}
function poCard(s,g,isFinal,toilet,championship){
  const playable=g.a&&g.b&&!g.final;
  const side=(id,pts,from)=>{
    const placeholder=from?`${from.startsWith('W')!==toilet?'Winner':'Loser'} of game ${Number(from.slice(1))}`:'To be decided';
    const rank=id&&poRank(s,id);
    const selected=g.decided===id&&id;
    const score=g.final&&Number.isFinite(pts)?fixed(pts):'';
    const content=`<span class="po-rank">${rank?'#'+rank:'–'}</span><span>${id?name(id):esc(placeholder)}</span>
      <b>${score}</b><span class="po-mark" aria-hidden="true">${selected?'✓':playable?'○':''}</span>`;
    const cls=`class="po-side${selected?' po-picked':''}${!id?' po-await':''}"`;
    const result=selected?(toilet?'Lower score':'Winner'):'';
    return playable?`<button type="button" ${cls} data-game="${g.match}" data-pick="${id}" aria-label="Pick ${name(id)} to ${toilet?'lose':'win'} ${labels[s.league]} game ${g.match}" aria-pressed="${!!selected}">${content}</button>`:
      `<div ${cls}>${content}${result?`<span class="po-sr">${result}</span>`:''}</div>`;
  };
  const status=g.final?'Final':g.decided?'Your pick':playable?(toilet?'Pick loser':'Pick winner'):'Pending';
  const placement=championship&&g.place===5?'5th place':championship&&g.place===3?'3rd place':'Game '+g.match;
  const place=g.place>1&&g.week?` · Week ${g.week}`:'';
  return `<article class="po-card${isFinal?' po-final':''}">
    <div class="po-game"><span>${placement}${place}</span><b>${status}</b></div>
    ${side(g.a,g.x,g.fromA)}${side(g.b,g.y,g.fromB)}${poRivalry(g.a,g.b,s.league)}
  </article>`;
}
// Reuse the picks board's ordering and ownership, with this bracket's
// temporary winners. No user picks are copied to the season snapshot.
function poRookiePicks(s,matches){
  if(s.league!=='dynasty'||s.year!==year||!s.winners?.length)return '';
  const ledger=office.seasons.find(t=>t.league===s.league&&t.year===s.year);
  if(!ledger)return '';
  const {groups}=dynastyDraftOrder(ledger,matches);
  if(!groups)return '';
  const holders=new Map(offseasonCapital(ledger).picks.filter(p=>p.y===s.year+1&&p.r===1).map(p=>[p.origin,p.id]));
  const pick=row=>{
    const id=holders.get(row.id);
    const via=id===row.id?'':' via '+name(row.id);
    return `<p><b>${rookiePick(1,row.slot)}</b> ${name(id)}${via}<small>${row.slot>10?row.status:row.maxPF===null?'Max PF unavailable':fixed(row.maxPF)+' Max PF'}</small></p>`;
  };
  const simulated=matches.some(g=>!g.final&&g.decided);
  const labels=['Round 1 exits','Semifinal exits','Finalists'];
  const pending=['Decided after Round 1.','Decided after the semifinals.','Runner-up first, champion last.'];
  return `<section class="po-rookies">
    <div><h3>${s.year+1} rookie picks · ${simulated?'Your scenario':'Provisional'}</h3>
      <a href="#office/dynasty/picks/${s.year}/all">All picks ›</a></div>
    <small>${simulated?'Provisional order for this bracket only. ':groups.length<3?'Pick winners above to see who gets each pick. ':''}Lower regular-season Max PF picks first within each elimination round.</small>
    <div class="po-slots" aria-live="polite">${labels.map((label,i)=>{
      const pair=groups[i],first=7+i*2;
      const range=rookiePick(1,first)+'–'+rookiePick(1,first+1);
      return `<div><h4>${label} · ${range}</h4>${pair?pair.map(pick).join(''):'<small>'+pending[i]+'</small>'}</div>`;
    }).join('')}</div>
  </section>`;
}
function poRounds(s,games,picks,side){
  const matches=poResolve(games,picks);
  const primary=matches.filter(g=>!(g.place>1));
  const extras=matches.filter(g=>g.place>1);
  const rounds=[...new Set(primary.map(g=>g.round))];
  const championship=side==='winners';
  const toilet=!!s.toilet&&!championship;
  const finale=matches.find(g=>g.place===1)||
    (primary.filter(g=>g.round===rounds.at(-1)).length===1?primary.at(-1):null);
  const renderRound=round=>{
    const entries=primary.filter(g=>g.round===round);
    const week=entries.find(g=>g.week)?.week;
    const label=round===rounds.at(-1)?(toilet?'Toilet bowl':'Final'):rounds.length===3&&round===rounds[1]?'Semifinals':'Round '+round;
    return `<div class="po-round"><div class="po-round-head"><h3>${label}</h3>${week?`<small>Week ${week}</small>`:''}</div>
      <div class="po-stack">${entries.map(g=>poCard(s,g,g===finale,toilet,championship)).join('')}</div></div>`;
  };
  const champ=finale?.decided;
  const crown=championship?'Champion':toilet?'Last place':'Consolation winner';
  const summary=champ?`${championship?icon('trophy'):''} ${finale.final?crown:crown+' pick'} · ${name(champ)}`:
    picks.size?`${picks.size} pick${picks.size===1?'':'s'} made`:'';
  return `<div class="po-grid" style="--po-rounds:${rounds.length}">${rounds.map(renderRound).join('')}</div>
    <div class="po-foot"><strong role="status">${summary}</strong>${picks.size?'<button type="button" data-clear>Reset picks</button>':''}</div>
    ${championship?poRookiePicks(s,primary):''}
    ${extras.length?`<details class="po-extra"><summary>Placement games · ${extras.length}</summary>
      <div>${extras.map(g=>poCard(s,g,false,toilet,championship)).join('')}</div></details>`:''}`;
}
function poConfig(f,seasonYear,sub){
  const desired=f==='both'?formats:[f];
  const set=[...completed,...current.seasons,...poSeasons()].filter(s=>desired.includes(s.league));
  const years=[...new Set(set.map(s=>s.year))].sort((a,b)=>b-a);
  const y=years.includes(Number(seasonYear))?Number(seasonYear):years[0];
  const side=sub==='consolation'?'losers':'winners';
  const brackets=desired.flatMap(league=>{
    const selected=s=>s.league===league&&s.year===y;
    const history=completed.find(selected), now=current.seasons.find(selected);
    const official=poSeasons().find(selected);
    if(!history&&!now&&!official)return [];
    const s=official||{year:y,league};
    const mock=!s[side]?.length&&!!now&&!history;
    const games=mock?poMock(now.standings,side):s[side]||[];
    return [{s,history,mock,games,side}];
  });
  return {brackets,years,y,view:side==='winners'?'championship':'consolation'};
}
function poArchive(s,history,side){
  if(!history)return empty('No matchups are available for this bracket.');
  const titleGame=side==='winners';
  const finishers=history.results.filter(r=>titleGame?r.place<=6:r.place>6).sort((a,b)=>a.place-b.place);
  const [first,second]=finishers;
  return `<div class="po-history"><div><p class="kicker">Final standings</p>
    ${titleGame?`<h3>${icon('trophy')} ${owner(first.teamId,s.league)}</h3>
      <p>Runner-up · ${owner(second.teamId,s.league)}</p>
      ${first.finalsMVP?`<small>Finals MVP · ${esc(first.finalsMVP)}</small>`:''}
      ${poRivalry(first.teamId,second.teamId,s.league)}`:''}
    <small>Round-by-round results are unavailable for this bracket.</small></div>
    <ol>${finishers.map(r=>`<li value="${r.place}">${owner(r.teamId,s.league)} <small>Regular season #${r.regularSeasonRank}</small></li>`).join('')}</ol></div>`;
}
// Explain only a points berth that agrees with a real opening-round matchup.
function poBerth(s){
  if(!s?.winners?.length)return null;
  const season=current.seasons.find(t=>t.year===s.year&&t.league===s.league);
  if(!season||season.through!==14)return null;
  const [winner,next]=season.standings.filter(r=>r.rank>5).sort((a,b)=>b.pf-a.pf||a.rank-b.rank);
  if(!next||!s.winners.some(g=>g.round===1&&g.a&&g.b&&[g.a,g.b].includes(winner.id)))return null;
  const gap=Math.round(winner.pf*100)-Math.round(next.pf*100);
  const text=gap?`${name(winner.id)} earned the sixth spot, ${fixed(gap/100)} points ahead of ${name(next.id)}.`
    :`${name(winner.id)} tied ${name(next.id)} on points and earned the sixth spot on regular-season rank.`;
  return {winner,text};
}
function poBracket({s,history,mock,games,side}){
  const source=mock?'Projection':games.length?'Sleeper bracket':'Archive';
  const type=s.toilet&&side==='losers'?' · Toilet bowl':'';
  const date=games.length&&!mock&&postseason?.asOf?day(postseason.asOf):'';
  const notes=[];
  const berth=poBerth(s);
  if(mock)notes.push('Sample six-team bracket from regular-season ranks. Official matchups may differ.');
  if(type)notes.push('The lower score advances in this bracket. Checkmarks identify the losing team.');
  for(const g of games){
    for(const [before,after] of [[g.originalA,g.a],[g.originalB,g.b]]){
      // Sleeper records this same exchange on both sides of the bracket.
      if(berth&&g.round===1&&(side==='winners'?after:before)===berth.winner.id&&
        poRank(s,side==='winners'?before:after)===6)continue;
      if(before&&after&&before!==after)notes.push(`Sleeper lists ${name(after)} in place of ${name(before)} in game ${g.match}.`);
    }
  }
  return `<section class="box po-bracket">
    <div class="po-top"><div>${badge(s.league)}<h2>${leagueNames[s.league]}</h2></div><div><b>${s.year} · ${source}${type}</b><small>${date}</small></div></div>
    ${berth?`<p class="po-berth">${berth.text} <a href="#rewind/${s.league}/${s.year}/14">Replay the race →</a></p>`:''}
    ${notes.length?`<p class="po-caveat">${notes.join(' ')}</p>`:''}
    ${games.length?`<div id="po-${s.league}">${poRounds(s,games,new Map(),side)}</div>`:poArchive(s,history,side)}
    </section>`;
}
function bindPlayoffs(f,seasonYear,sub){
  const {view,brackets}=poConfig(f,seasonYear,sub);
  const picker=$('po-year');
  if(picker)picker.onchange=()=>{location.hash=`playoffs/${f}/${picker.value}/${view}`;};
  for(const {s,games,side} of brackets){
    const slot=$('po-'+s.league);
    if(!slot||!games.length)continue;
    const picks=new Map();
    slot.onclick=e=>{
      const button=e.target.closest('button');
      if(!button)return;
      const match=Number(button.dataset.game),winner=button.dataset.pick;
      if(button.hasAttribute('data-clear'))picks.clear();
      else{
        const g=poResolve(games,picks).find(g=>g.match===match);
        if(!g?.a||!g.b||g.final||![g.a,g.b].includes(winner))return;
        if(g.decided===winner)picks.delete(match);
        else picks.set(match,{a:g.a,b:g.b,winner});
      }
      const preserve=slot.querySelector('details')?.open;
      slot.innerHTML=poRounds(s,games,picks,side);
      if(preserve)slot.querySelector('details').open=true;
      const retain=slot.querySelector(`button[data-game="${match}"][data-pick="${winner}"]`)||slot.querySelector('button');
      retain?.focus({preventScroll:true});
    };
  }
}

// Count appearances by the same top-six final placement rule as owner profiles.
// W–L includes recorded championship-bracket games only, including placement games.
function poCareers(f){
  const games=poSeasons().filter(s=>inFormat(s,f)).flatMap(s=>(s.winners||[]).filter(poFinal));
  return teams.map(t=>{
    const seasons=entries(t.id,f);
    const row=stats(seasons);
    const finals=seasons.filter(r=>r.place<=2).length;
    const played=games.filter(g=>g.a===t.id||g.b===t.id);
    const w=played.filter(g=>g.winner===t.id).length;
    return {id:t.id,playoffs:row.playoffs,titles:row.rings,finals,w,l:played.length-w};
  }).filter(r=>r.playoffs||r.w+r.l)
    .sort((a,b)=>b.titles-a.titles||b.finals-a.finals||b.playoffs-a.playoffs||b.w-a.w);
}
function poUpsets(f){
  // Ranking gaps, not score spreads. Suppress consolation and placement games.
  const outcomes=[];
  for(const s of poSeasons().filter(s=>inFormat(s,f))){
    for(const g of (s.winners||[]).filter(m=>poFinal(m)&&!(m.place>1))){
      const winner=g.winner;
      const loser=g.a===winner?g.b:g.a;
      const top=poRank(s,loser),low=poRank(s,winner);
      if(!top||!low||top>=low)continue;
      const x=g.a===winner?g.x:g.y, y=g.a===winner?g.y:g.x;
      const detail=Number.isFinite(x)&&Number.isFinite(y)?`${fixed(x)}–${fixed(y)}`:'';
      outcomes.push({s,winner,loser,top,low,detail,label:g.place===1?'Final':'Round '+g.round,gap:low-top});
    }
  }
  // Standings alone can establish a title winner and runner-up but no earlier pairings.
  for(const s of completed.filter(s=>inFormat(s,f))){
    if(poSeasons().some(r=>r.year===s.year&&r.league===s.league&&r.winners?.some(g=>g.place===1&&poFinal(g))))continue;
    const first=s.results.find(r=>r.place===1),second=s.results.find(r=>r.place===2);
    const low=first?.regularSeasonRank,top=second?.regularSeasonRank;
    if(low&&top&&low>top)outcomes.push({s,winner:first.teamId,loser:second.teamId,top,low,label:'Final standings',gap:low-top});
  }
  return outcomes.sort((a,b)=>b.gap-a.gap||b.s.year-a.s.year);
}
function poHistory(f){
  const rows=poCareers(f);
  const upsets=poUpsets(f);
  const history=completed.filter(s=>inFormat(s,f));
  const played=poSeasons().filter(s=>inFormat(s,f)&&s.winners?.some(poFinal));
  const earliest=Math.min(...history.map(s=>s.year));
  const board=rows.map(r=>tr(owner(r.id,f),r.playoffs,
    r.w+r.l?wl(r):'—',r.finals,r.titles,r.finals?pct(r.titles,r.finals):'—'));
  const item=({s,winner,loser,top,low,detail,label,gap})=>{
    const link=detail&&valid(winner)&&valid(loser)?`compare/${winner}/${loser}/${s.league}/playoffs`:`playoffs/${s.league}/${s.year}/championship`;
    return `<a href="#${link}"><span><small>${season(s)} · ${label}${detail?' · '+detail:''}</small>#${low} ${name(winner)} beat #${top} ${name(loser)}</span><b>+${gap}</b></a>`;
  };
  return `${section('Playoff history','history/'+f,'Season results')}
    <p class="fine">All ${history.length} completed seasons${history.length?' since '+earliest:''}. A top-six finish counts as a playoff trip. Conversion is titles divided by finals appearances.</p>
    <div class="po-history-grid">
      <div class="box po-stats">
        <h3>Postseason careers</h3>
        ${table(['Owner','Trips','W–L','Finals','Titles','Conversion'],board)}
        <small>${played.length?`W–L covers ${played.length} championship brackets with recorded results, including third and fifth place games. Dashes mean no recorded games.`:'Game records require confirmed bracket results.'}</small>
      </div>
      <div class="box board po-upsets"><h3>Biggest upsets</h3>
        <small>By regular-season rank gap, excluding placement games.</small>
        ${upsets.slice(0,6).map(item).join('')||'<p>No recorded upsets.</p>'}
        ${upsets.length>6?`<details><summary>More upsets (${upsets.length-6})</summary>${upsets.slice(6).map(item).join('')}</details>`:''}
      </div>
    </div>`;
}
function playoffView(f,seasonYear,sub){
  const {brackets,years,y,view}=poConfig(f,seasonYear,sub);
  const pickable=brackets.some(b=>b.games.some(g=>!poFinal(g)));
  const bracketLinks=['championship','consolation'].map(k=>
    `<a href="#playoffs/${f}/${y}/${k}"${view===k?' aria-current="true"':''}>${k==='championship'?'Championship':'Consolation'}</a>`).join('');
  return `<div class="po">
    ${title('Postseason','Playoff Central')}
    <div class="po-controls">${formatTabs('playoffs',f,'/'+y+'/'+view)}
      <div class="tabs">${bracketLinks}</div>${choose('Season','po-year',years.map(v=>[v,v]),y)}
    </div>
    ${yearOptions(f).some(([k])=>k===y)?`<div class="jumpLinks"><a href="#race/${f}/${y}">Playoff odds</a><a href="#rewind/${f}/${y}">Playoff rewind</a><a href="#match/${f}/${y}">Matchup Center</a><a href="#preview/${f}/${y}">Game previews</a><a href="#club/${f}/picks/${y}">Pick ’em</a><a href="#recaps/${f}/${y}">Weekly</a></div>`:''}
    ${pickable?'<p class="po-hint">Tap a team to project the next round. Your picks reset when you leave or switch brackets.</p>':''}
    <p class="fine po-help">Numbers show regular-season ranks. The top five qualify by record. The highest scorer outside that group gets the sixth spot.</p>
    ${brackets.map(poBracket).join('')}${poHistory(f)}
  </div>`;
}
