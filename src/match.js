'use strict';

function matchKind(g){
  if(g.side==='regular')return 'Regular season';
  if(g.side==='championship')return g.place===1?'Title game':g.place===3?'Third place':g.place===5?'Fifth place':wkRound(g.week);
  if(g.lower&&g.place&&g.place!==1)return 'Toilet bowl placement';
  return wkKind(g);
}
function matchState(f,y,z,q){
  const league=formats.includes(f)?f:formats[0];
  const seasons=snapshots.filter(s=>s.league===league);
  const s=seasons.find(t=>t.year===Number(y))||seasons[0];
  if(!s)return null;
  // Only offer confirmed fixtures. Never project the next round's winner.
  const limit=Math.min(17,wkLast(s)+1);
  const weeks=[...new Set(clubGames(league,s.year).map(r=>r.week).filter(w=>w<=limit))].sort((a,b)=>b-a);
  const week=weeks.includes(+z)?+z:weeks[0];
  const fixtures=week?wkGames(s,week,true):[];
  const found=fixtures.find(t=>t.a===q||t.b===q);
  const g=found&&found.b===q?{...found,a:found.b,b:found.a}:found||fixtures[0];
  return {s,weeks,fixtures,g,missing:!found&&teams.find(t=>t.id===q)?.id};
}
function matchControls({s,weeks,fixtures,g}){
  const {league:l,year:y}=s;
  const games=fixtures.map(t=>{
    const {a,b}=clubPair(t,g.a,g.b)?g:t;
    return [a,owners[a].owner+' vs '+owners[b].owner+(t.side==='regular'?'':' · '+matchKind(t))];
  });
  return `<div class="match-controls">${choose('League','match-league',formats.map(v=>[v,labels[v]]),l)}
    ${choose('Season','match-year',yearOptions(l),y)}
    ${g?choose('Week','match-week',weeks.map(w=>[w,'Week '+w]),g.week)+choose('Game','match-game',games,g.a):''}
    ${g?`<a href="#match/${l}/${y}/${g.week}/${g.b}" aria-label="Swap owners">⇄</a>`:''}</div>`;
}
function matchRecord(rows){
  const w=rows.filter(r=>r.x>r.y).length,l=rows.filter(r=>r.x<r.y).length;
  return {w,l,t:rows.length-w-l};
}
function matchHistory(g){
  const {a,b,league,year,week}=g;
  const regular=pair(a,b,league).filter(t=>t.year<year||t.year===year&&t.week<week)
    .map(t=>({...t,side:'regular'}));
  const post=snapshots.filter(s=>s.league===league&&s.year<=year).flatMap(s=>{
    const bracket=wkPost(s);
    if(!bracket)return [];
    const meets=[...bracket.winners,...bracket.losers].filter(t=>clubPair(t,a,b)&&(s.year<year||t.week<week));
    return meets.flatMap(t=>wkGames(s,t.week).filter(m=>clubPair(m,a,b)).map(m=>m.a===a?m:{...m,a,b,x:m.y,y:m.x}));
  });
  return {regular,post,log:[...regular,...post].sort((u,v)=>v.year-u.year||v.week-u.week)};
}
function matchPercentile(value,list){
  // Share of the other teams beaten, with half a win per tie.
  if(list.length<2)return .5;
  const points=sum(list,n=>n<value?1:n===value?.5:0);
  return (points-.5)/(list.length-1);
}
function matchSeason(s,g){
  const through=Math.min(g.week-1,s.through);
  if(!through)return null;
  const {a,b}=g;
  const weeks=[];
  let rows;
  for(let w=1;w<=through;w++){
    const slate={...s,through:w,games:s.games.filter(([n])=>n<=w)};
    rows=analyticsModel(slate).rows;
    const board=issue(slate,w).board;
    const side=id=>{
      const power=rows.findIndex(t=>t.id===id)+1;
      const {score,opp}=rows[power-1].scores[w-1];
      return {score,opp,power,rank:board.findIndex(t=>t.id===id)+1};
    };
    weeks.push({week:w,left:side(a),right:side(b)});
  }
  const lu=lineups.seasons.find(t=>t.year===s.year&&t.league===s.league);
  for(const [index,row] of rows.entries()){
    const starts=lu?.owners[row.id]?.slice(0,through)||[];
    const best=sum(starts,t=>Math.round(t[1]*100));
    row.eff=starts.length===through&&best>0?sum(starts,t=>Math.round(t[0]*100))/best:null;
    row.total=sum(row.scores.slice(-4),t=>Math.round(t.score*100))/100;
    row.powerRank=index+1;
  }
  const recent=through>=4?'Last 4':through+' wk'+(through>1?'s':'');
  // All metrics point outwards for the better result, including power.
  const metrics=[
    ['Record','Record',r=>2*r.w+r.t,wl],
    ['PPG','Points / week',r=>r.avg,r=>fixed(r.avg)],
    [recent,recent+' · total',r=>r.total,r=>fixed(r.total)],
    ['All-play','All-play',r=>2*r.all.w+r.all.t,r=>wl(r.all)],
    ['Efficiency','Lineup efficiency',r=>r.eff,r=>pct(r.eff,1)],
    ['Power','Power rank',r=>r.power,r=>'#'+r.powerRank]
  ];
  const left=rows.find(t=>t.id===a),right=rows.find(t=>t.id===b);
  const axes=metrics.flatMap(([short,label,value,show])=>{
    const values=rows.map(value);
    if(!values.every(Number.isFinite))return [];
    return [{short,label,scores:[left,right].map(r=>({text:show(r),fraction:matchPercentile(value(r),values)}))}];
  });
  const replay=matchRecord(weeks.map(w=>({x:w.left.score,y:w.right.score})));
  return {weeks,left,right,axes,replay,through,count:rows.length};
}
function matchPrior(s,g){
  const games=clubGames(s.league,s.year).filter(t=>t.final&&t.week<g.week);
  return [g.a,g.b].map(id=>{
    const log=games.filter(r=>r.a===id||r.b===id).map(t=>t.a===id?t:{...t,a:id,b:t.a,x:t.y,y:t.x});
    const positions=new Map();
    const n=boxSeason(s.league,s.year)?.slots.length;
    let starts=0;
    for(const t of log){
      const players=weekBox(t.league,t.year,t.week,id);
      if(!n||players.length<n)continue;
      starts++;
      for(const [pid,pts] of players.slice(0,n)){
        if(pid==='0')continue;
        const pos=boxes.players[pid]?.[1]||'Other';
        positions.set(pos,(positions.get(pos)||0)+Math.round(pts*100));
      }
    }
    return {id,log,positions,starts};
  });
}

function matchLegend(g){
  return `<div class="match-key"><b>${name(g.a)}</b><b>${name(g.b)}</b></div>`;
}
function matchSymbol(i,x,y,color){
  return i?`<rect x="${x-4}" y="${y-4}" width="8" height="8" stroke="${color}" stroke-width="2.25" fill="white"/>`:
    `<circle cx="${x}" cy="${y}" r="5" stroke="white" stroke-width="1.6" fill="${color}"/>`;
}
function matchRadar(g,{axes,through,career=false}){
  const center=[200,128],radius=102;
  const point=(i,r)=>{
    const theta=(i/axes.length)*Math.PI*2;
    return [center[0]+r*Math.sin(theta),center[1]-r*Math.cos(theta)];
  };
  const points=fn=>axes.map((axis,i)=>point(i,radius*fn(axis)).join(',')).join(' ');
  const rings=[.25,.5,.75,1].map(r=>`<polygon points="${points(()=>r)}" stroke="${r===.5?'#8096ae':'#cad7e3'}" fill="none"/>`).join('');
  const spokes=axes.map(({short},i)=>{
    const [x,y]=point(i,radius+14);
    return `<path d="M${center.join(' ')}L${point(i,radius).join(' ')}" stroke="#cad7e3"/><text x="${x}" y="${y+5}" text-anchor="${Math.abs(x-center[0])<1?'middle':x>center[0]?'start':'end'}">${short}</text>`;
  }).join('');
  const profile=(id,index)=>{
    const color=museumPalette(id).field;
    return `<polygon points="${points(t=>t.scores[index].fraction)}" stroke="${color}" stroke-width="3" stroke-linejoin="round" ${index?'stroke-dasharray="6 4"':''} fill="${color}" fill-opacity=".11"/>
      ${axes.map(({scores,short},i)=>`<g><title>${name(id)} · ${short} · ${Math.round(100*scores[index].fraction)}%</title>${matchSymbol(index,...point(i,radius*scores[index].fraction),color)}</g>`).join('')}`;
  };
  return `<section class="box match-panel">${kicker(career?'Completed seasons · active owners':'Regular season · through Week '+through)}<h2>${career?'Career radar':'Stat radar'}</h2>${matchLegend(g)}
    <svg class="match-radar" viewBox="0 0 400 258" role="img" aria-label="League percentiles for ${name(g.a)} and ${name(g.b)}">${rings}${spokes}${profile(g.a,0)}${profile(g.b,1)}</svg>
    <p class="fine">Farther out means better. The middle ring is the 50th percentile. Ties count half.</p>
    <details><summary>Percentiles and method</summary>
    ${table(['Metric',name(g.a),name(g.b)],axes.map(t=>tr(t.short,...t.scores.map(v=>career?v.raw+' · '+pct(v.fraction,1):pct(v.fraction,1)))))}
    <p class="fine">${career?'Each row shows the result followed by its percentile among active owners with a completed season here. Finish and regular-season rank reward lower averages. Playoffs, podiums and titles are shares of seasons.':'Each spoke measures the share of other teams beaten in this league. Record and all-play use win rate. Power uses the rating behind the rank.'}</p></details></section>`;
}
function matchTrend(g,model,metric){
  const {weeks,count}=model;
  const ranked=metric!=='score',n=weeks.length;
  const values=weeks.flatMap(w=>[w.left[metric],w.right[metric]]);
  const low=ranked?1:Math.floor((Math.min(...values)-5)/20)*20;
  const step=Math.max(5,Math.ceil((Math.max(...values)+5-low)/25)*5);
  const high=ranked?count:low+step*5;
  const ticks=ranked?[1,3,6,9,count]:Array.from({length:6},(_,i)=>low+i*step);
  const x=i=>n===1?335:50+574*i/(n-1),y=v=>18+189*(ranked?v-low:high-v)/(high-low);
  const show=v=>ranked?'#'+v:fixed(v);
  const line=(key,id,index)=>{
    const color=museumPalette(id).field;
    return `<polyline points="${weeks.map((w,i)=>x(i)+','+y(w[key][metric])).join(' ')}" fill="none" stroke="${color}" stroke-width="3.2" ${index?'stroke-dasharray="8 4"':''} stroke-linejoin="round"/>`+
      weeks.map((w,i)=>`<g><title>W${w.week} · ${name(id)} · ${show(w[key][metric])}</title>${matchSymbol(index,x(i),y(w[key][metric]),color)}</g>`).join('');
  };
  return `<div class="match-scroll" tabindex="0" role="region" aria-label="Weekly chart">
    <svg class="match-trend" viewBox="0 0 646 240" role="img" aria-label="${ranked?metric==='rank'?'Standings':'Power rank':'Weekly points'} through Week ${n}">
    ${weeks.map((w,i)=>`<text x="${x(i)}" y="231" text-anchor="middle">${i+1}</text>${w.left.opp===g.b?`<rect x="${x(i)-10}" y="8" width="20" height="210" fill="#ffe399"/>`:''}`).join('')}
    ${ticks.map(t=>`<path d="M43 ${y(t)}H635" stroke="#cad7e3"/><text x="35" y="${y(t)+5}" text-anchor="end">${ranked?'#':''}${t}</text>`).join('')}
    ${line('left',g.a,0)}${line('right',g.b,1)}</svg></div>
    <p class="fine"><span class="ds-swipe">Swipe to see all weeks. </span>Gold marks actual meetings. ${ranked?'A higher line means a better rank.':'Points reflect official scores.'}</p>
    <details><summary>Weekly values and box scores</summary>${table(['Week',name(g.a),name(g.b)],weeks.map(w=>tr('W'+w.week,
      ...['left','right'].map((key,i)=>`<a href="${wkBox({...g,week:w.week},i?g.b:g.a)}">${show(w[key][metric])} vs ${name(w[key].opp)}</a>`))))}</details>`;
}
function matchChart(g,model){
  const {through}=model;
  return `<section class="box match-panel">${kicker('Regular season · through Week '+through)}<h2>Week by week</h2>
    <div class="match-tools">${matchLegend(g)}<div id="match-modes" role="group" aria-label="Weekly comparison">
    ${[['score','Scoring'],['power','Power rank'],['rank','Standings']].map(([key,label])=>`<button type="button" aria-pressed="${key==='score'}" data-match-mode="${key}">${label}</button>`).join('')}</div></div>
    <div id="match-chart" aria-live="polite">${matchTrend(g,model,'score')}</div></section>`;
}
function matchStats(g,model){
  const {axes,through}=model;
  const entries=axes.map(t=>`<div><strong>${t.scores[0].text}</strong><span>${t.label}</span><strong>${t.scores[1].text}</strong></div>`).join('');
  return `<section class="box match-panel">${kicker('Regular season · through Week '+through)}<h2>Tale of the tape</h2>
    <div class="match-metrics"><div><b>${owner(g.a,g.league)}</b><span>vs</span><b>${owner(g.b,g.league)}</b></div>${entries}</div>
    <p class="fine">All-play compares each score with the entire league that week. ${axes.length===6?'Efficiency divides starter points by the best modeled lineup total, including reserves.':'Lineup efficiency is unavailable for this period.'}</p></section>`;
}
function matchPositions(g,prior){
  const [left,right]=prior;
  if(!left.starts||!right.starts)return empty('Starter positions are unavailable for this period.');
  const entries=['QB','RB','WR','TE','K','DEF','Other'].filter(pos=>prior.some(t=>t.positions.has(pos))).map(pos=>{
    const [x,y]=prior.map(t=>Math.round((t.positions.get(pos)||0)/t.starts)/100);
    return {pos,x,y,lead:Math.abs(x-y),id:x===y?null:x>y?g.a:g.b};
  });
  const max=Math.max(1,...entries.flatMap(t=>[Math.abs(t.x),Math.abs(t.y)]));
  const bar=score=>`<span><b>${fixed(score)}</b><em aria-hidden="true"><i style="width:${100*Math.max(score,0)/max}%"></i></em></span>`;
  const best=entries.slice().sort((a,b)=>b.lead-a.lead)[0];
  return `<section class="box match-panel">${kicker('Starter points per game · through Week '+(g.week-1))}<h2>Positional advantages</h2>
    ${matchLegend(g)}${entries.map(t=>`<div class="match-position">${bar(t.x)}<b>${t.pos}</b>${bar(t.y)}
      <small>${t.id?name(t.id)+' +'+fixed(t.lead):'Even'}</small></div>`).join('')}
    ${best?.lead?`<p class="match-edge">${name(best.id)} leads by <b>${fixed(best.lead)}</b> points per game at ${best.pos}.</p>`:''}
    <p class="fine">Flex starts count at the player’s listed position. These averages include postseason games and exclude commissioner adjustments. ${name(left.id)} · ${left.starts} ${left.starts===1?'game':'games'}. ${name(right.id)} · ${right.starts} ${right.starts===1?'game':'games'}.</p></section>`;
}
function matchForm(g,prior){
  const weeks=Array.from({length:Math.min(4,g.week-1)},(_,i)=>Math.max(1,g.week-4)+i);
  const row=week=>`<div class="match-week">${prior.map(({id,log})=>{
    const t=log.find(r=>r.week===week);
    return t?`<a href="${wkBox(t,id)}"><b>${fixed(t.x)}</b><small>${t.x===t.y?'Tie':t.x>t.y?'W':'L'} vs ${name(t.b)}</small></a>`:'<span>No game</span>';
  }).join(`<span>W${week}</span>`)}</div>`;
  return `<section class="box match-panel">${kicker('Recent form · through Week '+(g.week-1))}
    <h2>${weeks.length===1?'Last week':'Last '+weeks.length+' weeks'}</h2>${matchLegend(g)}${weeks.map(row).join('')}
    <div class="match-week">${prior.map(t=>`<strong>${fixed(sum(t.log.filter(r=>weeks.includes(r.week)),r=>r.x))}</strong>`).join('<span>Total</span>')}</div>
    <p class="fine">Open a score for the box. W and L follow the higher score, including in the toilet bowl.</p></section>`;
}
function matchResult(t){
  if(!t.winner)return 'Tie';
  const id=name(t.winner);
  if(t.side==='regular')return id+' wins';
  if(t.lower)return id+(t.place===1?' finishes last':t.place?' takes the lower finish':' advances on the lower score');
  return id+(t.place===1&&t.side==='championship'?' wins the title':t.place?' wins the placement game':' advances');
}
function matchFinal(s,g){
  const t=wkGames(s,g.week).find(r=>clubPair(r,g.a,g.b));
  if(!t)return '';
  return `<details class="match-final box"><summary>Reveal the Week ${g.week} result</summary>
    <p><b>${name(t.a)} ${fixed(t.x)} · ${name(t.b)} ${fixed(t.y)}</b> &nbsp; ${matchResult(t)}.</p>
    <a href="${wkBox(g)}">Box score →</a> &nbsp; <a href="#recaps/${g.league}/${g.year}/${g.week}">Read the recap →</a></details>`;
}
function matchSeries(g,{regular,post,log}){
  const {a,b,league:l}=g;
  const line=t=>`<a href="${wkBox(t)}"><span><b>${t.year} · W${t.week}</b><small>${matchKind(t)}</small></span>
    <span><b>${fixed(t.x)} – ${fixed(t.y)}</b><small>${t.side==='regular'?t.x===t.y?'Tie':name(t.x>t.y?a:b)+' wins':matchResult(t)}</small></span></a>`;
  const years=snapshots.filter(s=>s.league===l).map(s=>s.year);
  return `<section class="box match-panel">${kicker(labels[l]+' · archived since '+Math.min(...years))}<h2>Previous meetings</h2>
    <p class="match-edge">Regular season · ${regular.length?name(a)+' '+wl(matchRecord(regular)):'First meeting'}</p>
    <p class="fine">${post.length?post.length+' postseason '+(post.length===1?'meeting':'meetings')+' included below. ':'No prior postseason meetings. '}Scores follow ${name(a)} then ${name(b)}. Open any game for the box score.</p>
    <div class="match-log">${log.map(line).join('')}</div>
    <a href="#compare/${a}/${b}/${l}">Full rivalry →</a></section>`;
}
function matchHeader(g,model,history){
  const {a,b,league:l,year:y,week:w}=g;
  const {regular}=history;
  const gap=model?Math.abs(model.left.avg-model.right.avg):0;
  const weekly=model?`<strong>${gap<.005?'Even on points per week.':'Separated by '+fixed(gap)+' points per week.'}</strong>`:'';
  const intro=regular.length?`${name(a)} went <b>${wl(matchRecord(regular))}</b> in ${regular.length} archived regular-season ${regular.length===1?'meeting':'meetings'}.`:'No earlier regular-season meeting is on file.';
  return `<div class="match-hero">${kicker('Matchup Center · '+season(g)+' · Week '+w+' / '+matchKind(g))}
    <h1>${name(a)} <i>vs</i> ${name(b)}</h1>${weekly}
    <p>${intro}${model?` Against ${name(b)} every week this regular season, ${name(a)} would be <b>${wl(model.replay)}</b>.`:''}</p>
    ${g.lower?`<p>${g.place===1?'The lower score finishes last.':g.place?'The lower score takes the lower finish.':'The lower score advances toward last place.'}</p>`:''}
    <div class="match-picks"><span>Model pick &nbsp;<b>${g.model?name(g.model):'None saved'}</b></span>
    <span>${g.guest?esc(g.guestName)+'’s pick &nbsp;<b>'+name(g.guest)+'</b>':'Guest pick &nbsp;<b>None saved</b>'}</span>
    <a href="#club/${l}/picks/${y}/${w}">Pick ’em →</a></div>
    ${g.lower?'<small>Picks are for the higher score.</small>':''}</div>`;
}
function matchView(f,y,z,q){
  const state=matchState(f,y,z,q);
  if(!state||!state.g)return title('Pregame','Matchup Center')+(state?matchControls(state):'')+empty('No confirmed games yet.');
  const {s,g,missing}=state;
  const {league:l,year:yr,week:w,a,b}=g;
  const model=matchSeason(s,g),history=matchHistory(g),prior=matchPrior(s,g);
  const palette=[a,b].map((id,i)=>`--match-${i}:${museumPalette(id).field};--match-trim-${i}:${museumPalette(id).trim}`).join(';');
  const art=museumPosterArt(a,b,l,history.regular,{...g,posterKind:matchKind(g)});
  const poster=museumStudio(art,`jet-lag-${l}-${yr}-w${w}-${a}-vs-${b}`,kicker('Matchup poster · Week '+w)+
    `<h2>${name(a)} vs ${name(b)}</h2><p>${season(g)} · ${matchKind(g)}. The poster shows the regular-season series before kickoff, in owner order.</p>`);
  return `<article class="match-page" style="${palette}">${matchControls(state)}
    ${missing?`<p class="notice">No confirmed game for ${name(missing)} in Week ${w}. Showing ${name(a)} vs ${name(b)}.</p>`:''}
    ${matchHeader(g,model,history)}
    ${matchFinal(s,g)}
    ${model?`<div class="match-grid">${matchChart(g,model)}${matchRadar(g,model)}</div>
      <div class="match-grid match-equal">${matchStats(g,model)}${matchPositions(g,prior)}</div>`:
      empty('Opening week. Season stats and starter comparisons begin after the first games.')}
    <div class="match-grid match-equal">${model?matchForm(g,prior):''}${matchSeries(g,history)}</div>
    <div class="match-links"><a href="#preview/${l}/${yr}/${w}">All Week ${w} previews →</a>
    <a href="#playoffs/${l}/${yr}/${g.side==='consolation'?'consolation':'championship'}">Bracket →</a>
    <a href="#cross/both/${yr}/${w}/${a}">${name(a)}’s week →</a></div>
    </article>${poster}`;
}
function bindMatch(f,y,z,q){
  if(typeof document==='undefined'||!$('match-league'))return;
  const {s,g}=matchState(f,y,z,q)||{};
  const update=()=>{
    const selected=matchState($('match-league').value,$('match-year')?.value,$('match-week')?.value,$('match-game')?.value);
    if(!selected)return;
    const {s,g}=selected;
    location.hash=`match/${s.league}/${s.year}`+(g?`/${g.week}/${g.a}`:'');
  };
  for(const id of ['league','year','week','game']){
    const field=$('match-'+id);
    if(field)field.onchange=update;
  }
  bindMatchTrend(s,g);
  bindMuseum(g?.league,'posters');
}
function bindMatchTrend(s,g){
  const chart=$('match-chart'),buttons=$('match-modes')?.querySelectorAll('button');
  if(chart&&buttons&&g){
    const model=matchSeason(s,g);
    for(const button of buttons)button.onclick=()=>{
      const metric=button.dataset.matchMode;
      if(!['score','power','rank'].includes(metric))return;
      for(const b of buttons)b.setAttribute('aria-pressed',String(b===button));
      chart.innerHTML=matchTrend(g,model,metric);
    };
  }
}
