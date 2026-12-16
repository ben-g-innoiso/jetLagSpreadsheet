'use strict';

function lineupRankings(s){
  return Object.entries(s.owners).map(([id,weekly])=>{
    const actual=sum(weekly,g=>Math.round(g[0]*100))/100;
    const best=sum(weekly,g=>Math.round(g[1]*100))/100;
    const perfect=weekly.filter(([x,y])=>x===y).length;
    return {id,actual,best,weekly,perfect,ratio:best>0?actual/best:0};
  }).sort((a,b)=>b.ratio-a.ratio||b.perfect-a.perfect||a.id.localeCompare(b.id));
}

function lineupDetail(row,s){
  const {id,weekly,actual,best,perfect}=row;
  const scale=Math.max(1,...weekly.map(w=>w[1]));
  const height=v=>Math.max(0,Math.min(100,v/scale*100)).toFixed(2)+'%';
  const gaps=weekly.map(([x,y])=>Math.round((y-x)*100)/100);
  const peak=Math.max(...gaps),wk=gaps.indexOf(peak)+1;
  return `<div class="lu-detail">
    <div class="lu-meta"><h3>${owner(id,s.league)}</h3><strong>${pct(actual,best)}</strong></div>
    <p class="fine">${perfect} perfect ${perfect===1?'lineup':'lineups'} in ${weekly.length} weeks${peak>0?` · Largest gap of ${fixed(peak)} in Week ${wk}`:''}</p>
    <div class="lu-chart" aria-hidden="true">${weekly.map(([x,y],i)=>`
      <div title="Week ${i+1} · ${fixed(x)} of ${fixed(y)}"><div class="lu-bar">
        <i style="height:${height(y)}"></i><b style="height:${height(x)}"></b>
      </div>${i+1}</div>`).join('')}</div>
    <div class="lu-legend"><span>Starters</span><span>Additional points available</span></div>
    <details><summary>Weekly scores</summary>
      ${table(['Week','Starters','Best','Gap'],weekly.map(([x,y],i)=>tr(i+1,fixed(x),fixed(y),fixed(gaps[i]))))}
    </details>
      ${s.adjusted?.[id]?.length?`<p class="fine lu-flag">Starter totals exclude commissioner changes in ${s.adjusted[id].length===1?'Week':'Weeks'} ${s.adjusted[id].join(', ')}.</p>`:''}
    ${Number.isFinite(s.reported?.[id])?`<p class="fine lu-flag">Sleeper lists ${fixed(s.reported[id])} potential points. Our weekly model totals ${fixed(best)}.</p>`:''}
  </div>`;
}

function lineupPanel(s){
  const rows=lineupRankings(s);
  const prefix='lu-'+s.league;
  return `<section class="box lu-panel">
    <div class="lu-top">${badge(s.league)}<span>${s.year} · Weeks 1–${s.through}</span></div>
    <div class="lu-main">
      <div>
        <div class="lu-label"><span>Owner</span><span>Starters</span><span>Best</span><span>Rate</span></div>
        ${rows.map((r,i)=>`<button type="button" class="lu-row" data-lineup="${r.id}" aria-pressed="${i===0}" aria-controls="${prefix}">
          <span><i>${i+1}</i>${name(r.id)}</span>
          <span>${fixed(r.actual)}</span><span>${fixed(r.best)}</span><b>${pct(r.actual,r.best)}</b>
        </button>`).join('')}
      </div>
      <div id="${prefix}" aria-live="polite">${lineupDetail(rows[0],s)}</div>
    </div>
  </section>`;
}

function lineupView(f,seasonYear){
  const seasons=lineups?.seasons||[];
  const years=[...new Set(seasons.map(s=>s.year))].sort((a,b)=>b-a);
  const y=years.includes(Number(seasonYear))?Number(seasonYear):years[0]||year;
  const tabs=[['power','Power rankings'],['luck','Expected wins'],['scoring','Weekly scoring'],['swap','Schedule swap']];
  const panels=formats.filter(l=>f==='both'||l===f).map(l=>{
    const s=seasons.find(r=>r.year===y&&r.league===l);
    return s&&Object.keys(s.owners).length?lineupPanel(s):empty(`No ${y} ${labels[l]} lineups available.`);
  });
  return `<div class="an-wrap">
    ${title('Regular season','Analytics')}
    <div class="an-modes">${tabs.map(([mode,label])=>`<a href="#analytics/${f}/${mode}/${y}">${label}</a>`).join('')}
      <a href="#lineups/${f}/${y}" aria-current="page">Lineup efficiency</a></div>
    <div class="an-filters">${formatTabs('lineups',f,'/'+y)}
      ${years.length?choose('Season','lineupYear',years.map(n=>[n,n]),y):''}</div>
    <div class="line"><h2>Lineup efficiency</h2></div>
    <p class="fine">The rate shows how much of each roster’s scoring potential made the starting lineup. Select an owner to explore the weekly scores.</p>
    <details class="an-method"><summary>How we estimate the best lineup</summary>
      <p>We fill each league’s starting slots using that week’s highest-scoring combination, including flex and superflex. A player can occupy only one slot. We divide total starter points by total optimal points. Perfect weeks have no gap.</p>
      <p>Sleeper’s historical matchups include reserve and taxi players without their weekly designations. We use the entire weekly roster and the latest position list, honoring each actual start. This measures roster potential with hindsight. It can differ from Sleeper’s own potential points and from the lineup a manager could submit. Commissioner score adjustments are excluded.</p>
    </details>
    <div class="split lu-panels">${panels.join('')}</div>
  </div>`;
}

function bindLineup(f,seasonYear){
  const select=$('lineupYear');
  if(!select)return;
  select.onchange=()=>{location.hash=`#lineups/${f}/${select.value}`;};
  for(const s of lineups.seasons.filter(s=>inFormat(s,f)&&s.year===Number(select.value))){
    const detail=$('lu-'+s.league);
    if(!detail)continue;
    const rows=lineupRankings(s);
    const buttons=detail.closest('.lu-panel').querySelectorAll('[data-lineup]');
    for(const btn of buttons)btn.onclick=()=>{
      for(const b of buttons)b.setAttribute('aria-pressed',String(b===btn));
      detail.innerHTML=lineupDetail(rows.find(r=>r.id===btn.dataset.lineup),s);
    };
  }
}
