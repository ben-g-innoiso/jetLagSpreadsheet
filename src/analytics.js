'use strict';

// Based on the old Analytics and statsEngine views. Each format has its own
// weekly field, even when the same owners and week numbers occur in both.
function analyticsModel(s) {
  const weeks=Array.from({length:s.through},()=>new Map());
  for (const [w,a,b,x,y] of s.games) {
    weeks[w-1].set(a,{score:x,opp:b});
    weeks[w-1].set(b,{score:y,opp:a});
  }
  const field=weeks.map(week=>{
    const scores=Array.from(week.values(),r=>r.score).sort((a,b)=>a-b);
    const n=scores.length;
    return {min:scores[0],max:scores[n-1],median:(scores[Math.floor((n-1)/2)]+scores[Math.floor(n/2)])/2};
  });
  const rows=allPlay(s).map(r=>{
    const all={w:0,l:0,t:0};
    const scores=weeks.map((week,i)=>{
      const {score,opp}=week.get(r.id);
      let wins=0,ties=0;
      for(const [id,o] of week)if(id!==r.id){
        if(score>o.score)wins++;
        if(score===o.score)ties++;
      }
      all.w+=wins;
      all.t+=ties;
      all.l+=week.size-1-wins-ties;
      return {score,opp,week:i+1,rate:(wins+ties/2)/(week.size-1),rank:week.size-wins-ties};
    });
    const avg=r.pf/s.through,recent=scores.slice(-4);
    const deviation=Math.sqrt(sum(scores,g=>(g.score-avg)**2)/scores.length);
    return {...r,all,scores,avg,deviation,recent:sum(recent,g=>g.rate)/recent.length,
      rate:r.expected/s.through,low:Math.min(...scores.map(g=>g.score)),high:Math.max(...scores.map(g=>g.score))};
  });
  // Mid-rank gives equal credit on ties. No raw point totals cross formats.
  const percentile=(r,metric)=>sum(rows,t=>t===r?0:metric(r)>metric(t)?1:metric(r)===metric(t)?.5:0)/(rows.length-1);
  for(const r of rows) {
    const points=percentile(r,t=>t.avg),steady=percentile(r,t=>-t.deviation);
    r.power=50*r.rate+25*r.recent+15*points+10*steady;
  }
  rows.sort((a,b)=>b.power-a.power||a.id.localeCompare(b.id));
  return {s,weeks,field,rows};
}

function analyticsCross(models){
  if(models.length!==2)return [];
  const rows=league=>models.find(m=>m.s.league===league).rows;
  const redraft=rows('redraft');
  return rows('dynasty').flatMap(d=>{
    const r=redraft.find(t=>t.id===d.id);
    return r?[{id:d.id,d:d.power,r:r.power,power:(d.power+r.power)/2}]:[];
  }).sort((a,b)=>b.power-a.power||a.id.localeCompare(b.id));
}

function analyticsReplay(model,id,schedule){
  const row=model.rows.find(t=>t.id===id);
  const result={w:0,l:0,t:0};
  const weeks=model.weeks.map((week,i)=>{
    const original=week.get(id),other=week.get(schedule);
    // The owners switch schedule slots, keeping their own weekly scores.
    // If their slots face one another they still play each other.
    const opp=other.opp===id?schedule:other.opp;
    const against=week.get(opp).score;
    const outcome=op=>original.score>op?'w':original.score<op?'l':'t';
    const letter=outcome(against);
    result[letter]++;
    return {week:i+1,opp,score:original.score,against,letter,before:outcome(week.get(original.opp).score)};
  });
  return {...result,weeks,delta:result.w+result.t/2-row.w-row.t/2};
}

function analyticsPower(models) {
  const combined=analyticsCross(models);
  const combinedBoard=combined.length?`<section class="box an-cross">
    <h2>Two-league rankings</h2>
    <p>Each format counts for half. Only owners in both leagues qualify.</p>
    <ol>${combined.map((r,i)=>`<li><span>${i+1}</span><div>${owner(r.id)}
      <small>Dynasty ${r.d.toFixed(1)} &nbsp;·&nbsp; Redraft ${r.r.toFixed(1)}</small></div>
      <i aria-hidden="true"><i style="width:${r.power}%"></i></i><b>${r.power.toFixed(1)}</b></li>`).join('')}</ol>
    </section>`:'';
  return `<details class="an-method"><summary>How we score teams</summary>
    <p>Each week, your all-play rate measures the share of opponents you would have beaten, with half credit for ties. Power awards up to 50 points for the season average and 25 for the last four weeks, or all weeks if fewer.</p>
    <p>Scoring average adds up to 15 points and consistency up to 10. For each, you earn the share of teams you outrank, with half credit for ties. A lower standard deviation means steadier scoring. Scores use unrounded values.</p>
    </details>${combinedBoard}<div class="an-grid">${models.map(({s,rows})=>
    `<section class="box an-panel"><div class="an-caption">${badge(s.league)}<h2>Power rankings</h2>
    <p class="fine">All-play win rate for the full season and the last ${Math.min(4,s.through)} weeks.</p></div>`+
    table(['Owner','Season','Recent','Power'],rows.map((r,i)=>tr(
      `<span class="an-rank">${i+1}</span>${owner(r.id,s.league)}`,pct(r.rate,1),pct(r.recent,1),
      `<span class="an-meter"><i aria-hidden="true"><i style="width:${r.power}%"></i></i><b>${r.power.toFixed(1)}</b></span>`)))+
    `</section>`).join('')}</div>`;
}

function analyticsLink(f,mode,y,id,schedule=''){
  return `#analytics/${f}/${mode}/${y}/${id}${schedule?'~'+schedule:''}`;
}

function analyticsSwap(model,id,schedule){
  const {s,rows}=model;
  const base=rows.find(r=>r.id===id),sim=analyticsReplay(model,id,schedule);
  const sims=rows.map(t=>({id:t.id,...analyticsReplay(model,id,t.id)})).sort((a,b)=>b.delta-a.delta||a.id.localeCompare(b.id));
  return `<section class="box an-panel"><div class="an-caption">${badge(s.league)}
    <h2>${name(id)} with ${name(schedule)}’s schedule</h2>
    <div class="an-outcome"><div><small>Actual</small><b>${wl(base)}</b></div>
      <div><small>Simulated</small><b>${wl(sim)}</b></div>
      <div><small>Wins gained</small><b class="${sim.delta<0?'rust':sim.delta>0?'green':''}">${sim.delta>0?'+':''}${sim.delta}</b></div></div>
    <h3>All ${rows.length} schedules</h3><p class="fine">Pick a record to test that schedule.</p>
    <div class="an-schedules">${sims.map(t=>`<a href="${analyticsLink(s.league,'swap',s.year,id,t.id)}" data-an-schedule="${t.id}"${schedule===t.id?' aria-current="true"':''}>${name(t.id)}<b>${wl(t)}</b></a>`).join('')}</div></div>`+
    table(['Wk','Opponent','Score','Actual','Sim.'],sim.weeks.map(g=>tr(
      g.week,owner(g.opp,s.league),`${fixed(g.score)} – ${fixed(g.against)}`,g.before.toUpperCase(),
      `<b class="${g.letter===g.before?'':g.letter==='w'?'green':g.letter==='l'?'rust':''}">${g.letter.toUpperCase()}</b>`)))+
    `</section>`;
}
function analyticsLuck(model,id){
  const {s,rows}=model;
  const lead=rows.find(t=>t.id===id);
  const X=n=>44+n/s.through*368,Y=n=>214-n/s.through*187;
  const ticks=[...new Set([0,Math.round(s.through/4),Math.round(s.through/2),Math.round(3*s.through/4),s.through])];
  const chart=`<svg class="an-svg" viewBox="0 0 450 265" role="group" aria-label="Expected wins by actual wins in ${season(s)}">
    <text x="44" y="16">Actual wins</text>
    <text x="228" y="258" text-anchor="middle">Expected wins</text>
    ${ticks.map(n=>`<path d="M${X(n)} 27V214 M44 ${Y(n)}H412" stroke="#dce4ee"/>
      <text x="${X(n)}" y="235" text-anchor="middle">${n}</text>
      <text x="32" y="${Y(n)+5}" text-anchor="end">${n}</text>`).join('')}
    <path d="M44 214L412 27" fill="none" stroke="#5f748c" stroke-width="1.6" stroke-dasharray="5 4"/>
    ${[...rows.filter(r=>r!==lead),lead].map(r=>{
      const label=`${name(r.id)} · ${fixed(r.expected)} expected, ${r.w+r.t/2} actual`;
      return `<a href="${analyticsLink(s.league,'luck',s.year,r.id)}" data-an-id="${r.id}" aria-label="${label}">
        <title>${label}</title><circle cx="${X(r.expected)}" cy="${Y(r.w+r.t/2)}" r="${r===lead?9:6}" stroke="${r===lead?'#071c37':'#fff'}" stroke-width="2" fill="${r===lead?'#ffcf42':r.luck>0?'#087858':'#bd593a'}"/></a>`;
    }).join('')}</svg>`;
  return `<section class="box an-panel"><div class="an-caption">${badge(s.league)}
    <h2>Expected standings</h2><p class="fine">Select a dot to see who finished above or below expectation.</p>
    ${chart}<p class="an-key"><b>${name(id)}</b> · ${lead.w+lead.t/2} actual wins · ${fixed(lead.expected)} expected · ${signed(lead.luck)} difference</p></div>`+
    table(['Owner','Record','All-play','Exp.','Luck'],[...rows].sort((a,b)=>b.expected-a.expected).map((r,i)=>tr(
      `<span class="an-rank">${i+1}</span>${owner(r.id,s.league)}`,wl(r),wl(r.all),fixed(r.expected),
      `<b class="${r.luck>=0?'green':'rust'}">${signed(r.luck)}</b>`)))+`</section>`;
}

function analyticsTrend(model,id){
  const {s,rows,field}=model;
  const r=rows.find(t=>t.id===id),n=field.length;
  const high=Math.max(50,Math.ceil(Math.max(...field.map(t=>t.max))/50)*50);
  const X=i=>n>1?43+378*i/(n-1):232;
  const Y=v=>208-180*v/high;
  const trace=fn=>field.map((m,i)=>`${X(i)},${Y(fn(m,i))}`);
  const band=trace(m=>m.max).concat(trace(m=>m.min).reverse()).join(' ');
  const above=r.scores.filter((g,i)=>g.score>field[i].median).length;
  const chart=`<svg class="an-svg" viewBox="0 0 450 250" role="img" aria-label="${name(id)} weekly points, league median and scoring range">
    ${Array.from({length:high/50+1},(_,i)=>`<path d="M43 ${Y(i*50)}h378" stroke="#d8e0e9"/>
      <text x="36" y="${Y(i*50)+5}" text-anchor="end">${i*50}</text>`).join('')}
    <polygon points="${band}" fill="#d2e3f5" opacity=".8"/>
    <polyline points="${trace(m=>m.median).join(' ')}" stroke="#9c5b0c" stroke-width="2.5" stroke-dasharray="6 4" fill="none"/>
    <polyline points="${trace((m,i)=>r.scores[i].score).join(' ')}" stroke="#164d86" stroke-linejoin="round" stroke-width="3" fill="none"/>
    ${r.scores.map((g,i)=>`<text x="${X(i)}" y="232" text-anchor="middle">${i+1}</text>
      <circle cx="${X(i)}" cy="${Y(g.score)}" r="4.5" stroke="#fff" stroke-width="2" fill="#164d86"><title>Week ${g.week} · ${fixed(g.score)} · Median ${fixed(field[i].median)}</title></circle>`).join('')}
    </svg>`;
  const steady=[...rows].sort((a,b)=>a.deviation-b.deviation);
  return `<section class="box an-panel"><div class="an-caption">${badge(s.league)}
    <h2>${name(id)} beat the median ${above} of ${n} weeks</h2>
    <p class="an-legend"><span>${name(id)}</span><span>Median</span><span>Low to high</span></p>${chart}
    <details class="an-values"><summary>Weekly points and league medians</summary>`+
    table(['Week',name(id),'Median','Low','High'],field.map((m,i)=>tr(i+1,fixed(r.scores[i].score),fixed(m.median),fixed(m.min),fixed(m.max))))+
    `</details><h3>Weekly scoring ranks</h3><p class="fine">1 is the highest score. Select an owner to update the chart.</p>
    <div class="an-heat" style="--weeks:${n}"><div><span>Week</span>${field.map((_,i)=>`<span>${i+1}</span>`).join('')}</div>
    ${steady.map(t=>`<a href="${analyticsLink(s.league,'scoring',s.year,t.id)}" data-an-id="${t.id}"${t.id===id?' aria-current="true"':''}>
      <b>${name(t.id)}</b>${t.scores.map(g=>`<span class="an-tone${Math.floor(4*(g.rank-1)/rows.length)}" title="Week ${g.week} · ${fixed(g.score)} points · Rank ${g.rank}">${g.rank}</span>`).join('')}</a>`).join('')}</div>
    <h3>Consistency</h3><p class="fine">Lower standard deviation (SD) means less variation around a team’s average points per game (PPG).</p></div>`+
    table(['Owner','PPG','Low','High','SD'],steady.map(t=>tr(owner(t.id,s.league),fixed(t.avg),fixed(t.low),fixed(t.high),`<b>${fixed(t.deviation)}</b>`)))+
    '</section>';
}

function analyticsState(f,sub,param,extra){
  const mode=['power','luck','scoring','swap'].includes(sub)?sub:/^\d{4}$/.test(sub)?'luck':'power';
  const ys=yearOptions(f),candidate=Number(/^\d{4}$/.test(sub)?sub:param);
  const y=ys.some(([v])=>v===candidate)?candidate:ys[0]?.[0];
  const list=snapshots.filter(s=>inFormat(s,f)&&s.year===y&&s.through>0);
  const roster=new Set(list.flatMap(s=>s.games.flatMap(g=>[g[1],g[2]])));
  const choices=ownerChoices().filter(([k])=>roster.has(k));
  const [who,other]=(extra||'').split('~');
  const id=roster.has(who)?who:roster.has('bennyg')?'bennyg':choices[0]?.[0];
  const schedule=roster.has(other)?other:roster.has('noah')&&id!=='noah'?'noah':choices.find(([k])=>k!==id)?.[0];
  return {mode,y,list,choices,id,schedule};
}

function analyticsPanels({mode,list,id,schedule}){
  const models=list.map(analyticsModel);
  if(mode==='power')return analyticsPower(models);
  return `<div class="an-grid">${models.map(model=>{
    const absent=(mode==='swap'?[id,schedule]:[id]).find(key=>!model.weeks[0].has(key));
    if(absent)return empty(`${name(absent)} has no games in ${season(model.s)}. Select another owner to include this league.`);
    return mode==='swap'?analyticsSwap(model,id,schedule):mode==='luck'?analyticsLuck(model,id):analyticsTrend(model,id);
  }).join('')}</div>`;
}

function analyticsView(f,sub='',param='',extra=''){
  const state=analyticsState(f,sub,param,extra);
  const {mode,y,list,id,schedule,choices}=state;
  const tabs=[['power','Power rankings'],['luck','Expected wins'],['scoring','Weekly scoring'],['swap','Schedule swap']];
  const explanation={
    power:'Power scores run from 0 to 100 and reward scoring, recent form and consistency.',
    luck:'Each week adds the fraction of league opponents you would have beaten. Ties count half. Luck is actual wins minus expected wins. The diagonal marks an even break.',
    scoring:'Compare each week’s score with the middle score and the full range in that league.',
    swap:'Keep your scores and play another owner’s opponents, week by week. When you played each other, that matchup stays the same. Ties count half toward wins gained.'
  };
  const heading=title('Regular season','Analytics');
  if(!list.length)return heading+empty('No completed weeks for this season.');
  const yearLabel=yearOptions(f);
  return `<div class="an-wrap">${heading}
    <div class="an-modes">${tabs.map(([k,label])=>`<a href="${analyticsLink(f,k,y,id,schedule)}"${mode===k?' aria-current="page"':''}>${label}</a>`).join('')}
      <a href="#charts/${f}/schedule/${y}/${id}">Schedule grid</a><a href="#charts/${f}/matrix/${y}/${id}">Chart room</a>
      <a href="#lineups/${f}/${y}">Lineup efficiency <span aria-hidden="true">↗</span></a></div>
    <div class="an-filters">${formatTabs('analytics',f,`/${mode}/${y}/${id}~${schedule}`)}
      ${choose('Season','anYear',yearLabel,y)}
      ${mode==='power'?'':choose(mode==='swap'?'Scores from':'Owner','anOwner',choices,id)}
      ${mode==='swap'?choose('Schedule from','anSchedule',choices,schedule):''}</div>
    ${review(list)}
    ${f==='both'&&list.length<2?`<p class="fine">${y} has weekly data for ${labels[list[0].league]} only.</p>`:''}
    <p class="fine">${explanation[mode]}</p>
    <div id="anResults">${analyticsPanels(state)}</div></div>`;
}

function bindAnalytics(f,sub='',param='',extra=''){
  const yearSelect=$('anYear'),person=$('anOwner'),opponents=$('anSchedule');
  if(!yearSelect)return;
  const state=analyticsState(f,sub,param,extra);
  yearSelect.onchange=()=>{location.hash=analyticsLink(f,state.mode,yearSelect.value,state.id,state.schedule);};
  if(!person)return;
  const refresh=()=>{
    state.id=person.value;
    if(opponents)state.schedule=opponents.value;
    $('anResults').innerHTML=analyticsPanels(state);
    const next=analyticsLink(f,state.mode,state.y,state.id,state.schedule);
    window.history.replaceState(null,'',next);
    for(const a of document.querySelectorAll('.an-wrap a[href^="#analytics/"]')){
      if(a.dataset.anId||a.dataset.anSchedule)continue;
      a.hash=a.hash.split('/').slice(0,4).join('/')+'/'+state.id+'~'+state.schedule;
    }
  };
  person.onchange=refresh;
  if(opponents)opponents.onchange=refresh;
  $('anResults').onclick=e=>{
    const link=e.target.closest('a[data-an-id],a[data-an-schedule]');
    if(!link||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    const leaguePanel=link.closest('section');
    const slot=Array.from(leaguePanel.parentElement.children).indexOf(leaguePanel);
    const value=link.dataset.anId||link.dataset.anSchedule;
    const key=link.dataset.anId?'id':'schedule';
    (key==='id'?person:opponents).value=value;
    refresh();
    const panel=$('anResults').querySelector('.an-grid').children[slot];
    panel.querySelector(`a[data-an-${key}="${value}"]`)?.focus({preventScroll:true});
  };
}
