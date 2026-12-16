'use strict';

// A new snapshot invalidates all replays. Only keep owner-independent results
// from the simulator so changing the highlighted team costs no extra draws.
const rewindCache=new WeakMap();
function rewindFrame(c){
  const {s,week}=c;
  if(!rewindCache.has(snapshots))rewindCache.set(snapshots,new Map());
  const cache=rewindCache.get(snapshots);
  const key=[s.league,s.year,week].join('/');
  if(cache.has(key))return cache.get(key);
  const m=raceModel(c);
  const through=Math.min(week,14);
  const power=analyticsModel({...s,through,games:s.games.filter(([w])=>w<=through)}).rows;
  const rows=m.order.map(i=>{
    const t=m.teams[i],rank=power.findIndex(r=>r.id===t.id);
    const g=c.games.find(g=>g.week===through&&(g.a===i||g.b===i));
    const side=g.a===i?0:1;
    return {id:t.id,rank:t.rank,record:wl(t),pf:t.pf,score:g.score[side],opp:c.ids[side?g.a:g.b],
      powerRank:rank+1,power:power[rank].power,
      play:t.play/m.draws,title:t.title/m.draws,playLabel:raceOdds(t.play,m.draws,!m.open),
      titleLabel:raceOdds(t.title,m.draws,raceTitleKnown(m,t)),status:raceStatus(m,t),
      field:m.field.includes(i),bye:m.open?t.rank<=2:!!t.bye};
  });
  const byId=Object.fromEntries(rows.map(t=>[t.id,t]));
  const points=rows.slice(5).sort((a,b)=>b.pf-a.pf||a.rank-b.rank);
  const frame={week,through,rows,byId,points,official:!!m.official,settled:m.settled};
  cache.set(key,frame);
  return frame;
}
function rewindTimeline(c){
  return Array.from({length:c.week},(_,i)=>rewindFrame(
    i+1===c.week?c:raceConfig(c.league,c.s.year,i+1,c.focus)
  ));
}
function rewindConfig(f,y,w,id){
  const c=raceConfig(f,y,w,id);
  if(!c)return null;
  if(!c.ids.includes(id)){
    const frame=rewindFrame(c);
    c.focus=c.week<=14?frame.points[0].id:frame.rows.reduce((a,b)=>a.title>=b.title?a:b).id;
  }
  return c;
}
function rewindRoute(c,week=c.week,id=c.focus){
  return '#rewind/'+c.league+'/'+c.s.year+'/'+week+'/'+id;
}
function rewindOwner(c,t){
  return `<a href="${rewindRoute(c,c.week,t.id)}" data-rw-owner="${t.id}" class="rw-owner"${t.id===c.focus?' aria-current="true"':''}
    style="--rw-field:${museumPalette(t.id).field};--rw-trim:${museumPalette(t.id).trim}">${name(t.id)}</a>`;
}
function rewindMove(n){
  return !n?'—':`<span class="${n>0?'rw-gain':'rw-loss'}">${n>0?'↑':'↓'}${Math.abs(n)}</span>`;
}
function rewindChange(t,prev,k){
  if(!prev)return '—';
  const d=t[k]-prev.byId[t.id][k];
  return `<span class="${d>.0005?'rw-gain':d<-.0005?'rw-loss':''}">${raceDelta(d)}</span>`;
}

// At the end of the regular season a change in the top five can put
// two entirely different teams in the race for the points berth.
function rewindPoints(c,frames){
  const frame=frames.at(-1),{through,points,rows}=frame;
  const [first,next]=points,prev=frames[through-2];
  const gap=first.pf-next.pf,span=first.pf-points.at(-1).pf||1;
  const story=[];
  if(prev){
    const old=prev.points[0],before=prev.byId[first.id].pf-prev.byId[next.id].pf;
    if(frame.byId[old.id].rank<=5)story.push(name(old.id)+' moved into the top five.');
    if(first.opp===next.id&&first.score!==next.score){
      const [win,loss]=first.score>next.score?[first,next]:[next,first];
      story.push(`${name(win.id)} beat ${name(loss.id)} by ${fixed((win.score-loss.score)/100)} in Week ${through}.`);
    }
    if(before<0)story.push(`${name(first.id)} trailed ${name(next.id)} by ${fixed(-before/100)} entering the week.`);
    else if(!story.length&&before!==gap)story.push(`${name(first.id)}’s lead over ${name(next.id)} ${before>gap?'shrank':'grew'} from ${fixed(before/100)} to ${fixed(gap/100)}.`);
  }
  const exception=frame.official&&!first.field&&points.find(t=>t.field);
  if(exception)story.push('The official bracket gives '+name(exception.id)+' the berth.');
  const bar=t=>{
    const behind=first.pf-t.pf;
    const label=t===first?(exception?'PF leader':through<14?'In position':'Points berth'):behind?'−'+fixed(behind/100):'Tied';
    return `<div class="rw-runner">${rewindOwner(c,t)}
      <div><i aria-hidden="true" style="width:${100*behind/span}%;background:${museumPalette(t.id).field}"></i>
      <span>${label}</span></div><b>${fixed(t.pf/100)}</b></div>`;
  };
  return `<section class="rw-points box">
    ${kicker('Sixth seed · '+(through===14?'Final points race':'Week '+through))}
    <h2>${name(first.id)} ${gap?'by <em>'+fixed(gap/100)+'.</em>':'and '+name(next.id)+' are tied.'}</h2>
    <p>${gap?name(next.id)+' is next in line. ':'The higher standing breaks a tie. '}The highest scorer outside the top five gets the last spot.</p>
    <div class="rw-five"><b>Top five by record</b> ${rows.slice(0,5).map(t=>name(t.id)).join(' · ')}</div>
    <div class="rw-runner rw-label"><b>Owner</b><span>Points behind</span><b>Total</b></div>
    ${points.map(bar).join('')}
    ${story.length?'<p class="rw-story">'+story.join(' ')+'</p>':''}
    </section>`;
}

function rewindChart(c,frames){
  const series=frames.map(f=>f.byId[c.focus]),t=series.at(-1),prev=frames.at(-2);
  const {ink,trim}=museumPalette(c.focus);
  const x=i=>series.length===1?50:(100*i/(series.length-1)).toFixed(3);
  const y=p=>(100*(1-p)).toFixed(3);
  const line=k=>`<polyline class="rw-${k}" fill="none" vector-effect="non-scaling-stroke"
    points="${series.map((t,i)=>x(i)+','+y(t[k])).join(' ')}"/>`;
  const markers=series.map((r,i)=>{
    const label=`Week ${i+1} · Playoffs ${r.playLabel} · Title ${r.titleLabel}`;
    return `<a class="rw-mark" style="left:${x(i)}%;width:${100/series.length}%;--rw-align:-${x(i)}%" aria-label="${label}"
      href="${rewindRoute(c,i+1)}" data-rw-week="${i+1}">
      <i style="top:${y(r.play)}%"></i><i style="top:${y(r.title)}%"></i><b>${i+1}</b>
    </a>`;
  }).join('');
  const metric=(k,label)=>`<div><b>${label}</b><strong>${t[k+'Label']}</strong>
    <small>${prev?raceDelta(t[k]-prev.byId[t.id][k])+' this week':'Opening week'}</small></div>`;
  return `<section class="rw-chart" id="rw-chart" tabindex="-1" style="--rw-ink:${ink};--rw-trim:${trim}">
    ${kicker(season(c.s)+' · Week '+c.week)}
    <h2>${name(t.id)}</h2>
    <p>${t.status} · ${t.record} · No. ${t.rank} by record</p>
    <div class="rw-values">${metric('play','Playoffs')}${metric('title','Title')}</div>
    <div class="rw-plot">
      ${[100,75,50,25,0].map(v=>`<span style="top:${y(v/100)}%">${v}%</span>`).join('')}
      <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">${line('play')}${line('title')}</svg>
      ${markers}
    </div>
    <small>Select a week on the chart to rewind. Changes are in percentage points (pp).</small>
    <a class="rw-sim" href="#race/${c.league}/${c.s.year}/${c.week}/${c.focus}">Open Playoff Machine →</a>
    </section>`;
}

function rewindSwings(c,frames){
  const now=frames.at(-1),prev=frames.at(-2);
  if(!prev)return '<p class="fine rw-start">Week 1 sets the baseline. Weekly swings start in Week 2.</p>';
  const cards=(k,label)=>{
    const delta=t=>t[k]-prev.byId[t.id][k];
    const sorted=now.rows.slice().sort((a,b)=>delta(b)-delta(a));
    return [sorted[0],sorted.at(-1)].map(t=>{
      const before=prev.byId[t.id];
      return `<article>${kicker(label+' · '+(delta(t)>0?'Biggest gain':'Biggest drop'))}
        ${rewindOwner(c,t)}<strong>${rewindChange(t,prev,k)}</strong>
        <small>${before[k+'Label']} → ${t[k+'Label']}</small></article>`;
    }).join('');
  };
  return `${section('Biggest swings','recaps/'+c.league+'/'+c.s.year+'/'+c.week,'Week '+c.week+' recap')}
    <div class="rw-swings box">${c.week<=14?cards('play','Playoffs'):''}${cards('title','Title')}</div>`;
}
// Identical 0–100 scales make team histories comparable across each column.
function rewindTrend(frames,t,k,readout){
  if(frames.length===1)return readout;
  const color=museumPalette(t.id).field;
  const coords=frames.map((f,i)=>{
    const value=f.byId[t.id][k]*(k==='power'?1:100);
    return [(72*i/(frames.length-1)).toFixed(1),(26-value*.24).toFixed(1)];
  });
  const curve='M'+coords.join(' L');
  return `<div class="rw-trend"><svg aria-hidden="true" width="76" height="30" viewBox="-2 0 76 30">
    <path fill="${color}" fill-opacity=".12" d="${curve} V28 H0Z"/>
    <path d="${curve}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>
    <circle cx="72" cy="${coords.at(-1)[1]}" r="2" fill="${color}"/>
  </svg><div>${readout}</div></div>`;
}
function rewindBoard(c,frames){
  const frame=frames.at(-1),prev=frames.at(-2);
  const row=t=>{
    const old=prev?.byId[t.id];
    const tag=!t.field?'—':t.bye?'Bye':t.rank>5?'Points':'In';
    return `<tr${t.id===c.focus?' class="rw-active"':''}>
      <td><b>${t.rank}</b> ${rewindOwner(c,t)}</td>
      <td>${t.record}</td><td>${fixed(t.pf/100)}</td>
      <td>${tag}</td>
      ${['play','title'].map(k=>'<td>'+rewindTrend(frames,t,k,'<b>'+t[k+'Label']+'</b><small>'+rewindChange(t,prev,k)+'</small>')+'</td>').join('')}
      <td>${rewindTrend(frames,t,'power',`<b>#${t.powerRank}</b> ${old?rewindMove(old.powerRank-t.powerRank):''}<small>${t.power.toFixed(1)} / 100</small>`)}</td>
    </tr>`;
  };
  const history=frames.map(f=>{
    const t=f.byId[c.focus];
    return tr(`<a class="owner" href="${rewindRoute(c,f.week)}" data-rw-week="${f.week}">Week ${f.week}</a>`,
      t.record,'#'+t.rank,'#'+t.powerRank,t.playLabel,t.titleLabel);
  });
  return `${section('Standings &amp; power','analytics/'+c.league+'/power/'+c.s.year,'Season analytics')}
    <p class="fine">Select an owner to chart their odds. ${frame.official?'The field follows Sleeper’s bracket.':'The field shows who would qualify on these standings.'}
    ${c.week>14?'Records, points and power stay at Week 14. ':''}Arrows track power rank. Odds changes are in percentage points (pp).</p>
    <div class="rw-board box">${table(['Owner','Record','Points','Field','Playoffs','Title','Power'],frame.rows.map(row))}</div>
    <details class="rw-history box"><summary>${name(c.focus)} · Weekly numbers</summary>
      ${table(['Week','Record','Rank','Power','Playoffs','Title'],history)}</details>
    <details class="rw-method box"><summary>How the replay works</summary>
      <p>Each estimate uses 3,000 repeatable Playoff Machine simulations with the saved schedule and regular-season scores up to that week. Known bracket results replace simulations as games finish. A small change can be sampling noise. A team can still miss after making the field in every simulation, or qualify after missing in every run.</p>
      <p>Ties count as half a win. Points break record ties, then owner ID. The top two get byes. The next three qualify by record and the highest remaining points total gets the sixth spot. The published bracket takes priority.</p>
      <p>Power weighs results against every team each week (50%), the last four weeks (25%), scoring average (15%) and consistency (10%). Points use official weekly scores.${c.league==='redraft'&&c.s.year===2023&&c.week>=14?' Noah’s weekly sum is one point higher than the season archive.':''}</p>
    </details>`;
}

function rewindBody(c){
  const frames=rewindTimeline(c);
  return `<div class="rw-pair">${rewindPoints(c,frames)}${rewindChart(c,frames)}</div>
    ${rewindSwings(c,frames)}${rewindBoard(c,frames)}`;
}
function rewindView(f,y,w,id){
  const c=rewindConfig(f,y,w,id);
  const head=title('Postseason','Playoff rewind');
  if(!c)return head+empty('Rewind needs scores and a complete 14-week schedule.');
  const {s,league,week,last,focus}=c;
  const ticks=Array.from({length:last},(_,i)=>`<button type="button" data-rw-week="${i+1}"
    aria-label="Week ${i+1}" aria-pressed="${i+1===week}">${i+1}</button>`).join('');
  const years=c.choices.map(v=>[v.year,v.year]);
  return `<div class="rw-page">
    <div class="rw-tools">${head}
      ${tabs(league,formats,v=>'rewind/'+v+'/'+s.year+'/'+week+'/'+focus)}
      ${choose('Season','rw-year',years,s.year)}
      ${choose('Track owner','rw-owner',c.ids.map(id=>[id,owners[id]?.owner||id]),focus)}
    </div>
    ${/^\d{4}$/.test(y)&&Number(y)!==s.year?'<p class="notice">Weekly scores are unavailable for that season. Showing '+season(s)+'.</p>':''}
    <div class="rw-controls box" id="rw-controls">
      <div><button type="button" id="rw-prev" aria-label="Previous week"${week===1?' disabled':''}>‹</button>
        <output id="rw-label" for="rw-range">Week ${week}</output>
        <button type="button" id="rw-next" aria-label="Next week"${week===last?' disabled':''}>›</button></div>
      <div><input id="rw-range" type="range" aria-label="Through week" min="1" max="${last}" step="1" value="${week}"${last===1?' disabled':''}>
        <div class="rw-weeks">${ticks}</div></div>
    </div>
    <div id="rw-body">${rewindBody(c)}</div></div>`;
}

function bindRewind(f,y,w,id){
  const body=$('rw-body'),range=$('rw-range'),controls=$('rw-controls'),pick=$('rw-owner'),year=$('rw-year');
  const back=$('rw-prev'),next=$('rw-next'),label=$('rw-label');
  if(!body||!range||!controls||!pick||!year||!back||!next||!label)return;
  let c=rewindConfig(f,y,w,id);
  if(!c)return;
  function show(week,owner,goToChart=false){
    if(!Number.isInteger(week)||week<1||week>c.last||!c.ids.includes(owner))return;
    const updated=raceConfig(c.league,c.s.year,week,owner);
    if(!updated)return;
    c=updated;
    range.value=String(week);
    pick.value=c.focus;
    label.textContent='Week '+week;
    back.disabled=week===1;
    next.disabled=week===c.last;
    controls.querySelectorAll?.('[data-rw-week]').forEach(button=>{
      button.setAttribute('aria-pressed',String(Number(button.dataset.rwWeek)===week));
    });
    controls.closest?.('.rw-page')?.querySelectorAll('.tabs a').forEach(a=>{
      a.hash=a.hash.split('/').slice(0,3).join('/')+'/'+week+'/'+owner;
    });
    body.innerHTML=rewindBody(c);
    if(typeof window!=='undefined')window.history?.replaceState?.(null,'',rewindRoute(c));
    if(goToChart){
      $('rw-chart')?.focus?.({preventScroll:true});
      $('rw-chart')?.scrollIntoView?.({block:'nearest'});
    }
  }
  year.onchange=()=>{
    const target=c.choices.find(v=>String(v.year)===year.value);
    if(target)location.hash='rewind/'+c.league+'/'+target.year+'/'+c.week+'/'+c.focus;
  };
  pick.onchange=()=>show(c.week,pick.value);
  range.oninput=()=>show(Number(range.value),c.focus);
  back.onclick=()=>show(c.week-1,c.focus);
  next.onclick=()=>show(c.week+1,c.focus);
  controls.onclick=body.onclick=e=>{
    const el=e.target.closest('[data-rw-owner],[data-rw-week]');
    if(!el||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    show(Number(el.dataset.rwWeek??c.week),el.dataset.rwOwner??c.focus,body.contains?.(el));
  };
}
