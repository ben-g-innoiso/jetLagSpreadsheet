'use strict';

// Keep game margins and replay boundaries in integer hundredths.
const crossCents = points => Math.round(100*points);
const crossScore = cents => fixed(cents/100);
const crossResult = (x,y) => x===y?'T':x>y?'W':'L';
const crossCredit = r => 2*r.w+r.t;
const crossPath = (y,w,id) => '#cross/both/'+y+'/'+w+'/'+id;
const crossPlayer = p => '<a href="#players/both/'+encodeURIComponent(p)+'">'+esc(playerName(p))+'</a>';
function crossRecord(rows){
  const r={w:0,l:0,t:0};
  for(const g of rows)r[g.result.toLowerCase()]++;
  return r;
}
function crossField(rows){
  return {w:sum(rows,g=>g.field.w),l:sum(rows,g=>g.field.l),t:sum(rows,g=>g.field.t)};
}
function crossRank(rows,compare){
  rows.sort(compare);
  rows.forEach((r,i)=>{r.rank=i&&!compare(rows[i-1],r)?rows[i-1].rank:i+1;});
  return rows;
}
function crossLeague(s,week){
  const logs=new Map(), box=typeof boxSeason==='function'?boxSeason(s.league,s.year):null;
  for(let n=1;n<=week;n++){
    const slate=s.games.filter(g=>g[0]===n).flatMap(([,a,b,x,y])=>[
      {id:a,opp:b,x:crossCents(x),y:crossCents(y)},
      {id:b,opp:a,x:crossCents(y),y:crossCents(x)}
    ]);
    for(const g of slate){
      const players=box?.weeks?.[n-1]?.[g.id];
      const starters=players&&box.slots?.length&&players.length>=box.slots.length
        ?new Map(players.slice(0,box.slots.length).filter(([p,x])=>p&&p!=='0'&&Number.isFinite(x)).map(([p,x])=>[p,crossCents(x)])):null;
      const peers=slate.filter(v=>v.id!==g.id);
      const field=crossRecord(peers.map(p=>({result:crossResult(g.x,p.x)})));
      if(!logs.has(g.id))logs.set(g.id,[]);
      logs.get(g.id).push({...g,n,league:s.league,starters,field,result:crossResult(g.x,g.y)});
    }
  }
  const through=n=>crossRank([...logs].map(([id,list])=>{
    const rows=list.filter(g=>g.n<=n);
    return {id,rows,...crossRecord(rows),pf:sum(rows,g=>g.x),field:crossField(rows)};
  }), (a,b)=>crossCredit(b)-crossCredit(a)||b.pf-a.pf);
  const previous=week>1?through(week-1):[];
  return new Map(through(week).map(r=>[r.id,{...r,s,prev:previous.find(p=>p.id===r.id)?.rank,game:r.rows.find(g=>g.n===week)}]));
}

function crossConflicts(week,leagues,id){
  const clashes=[],shared=[];
  let covered=0;
  for(let n=1;n<=week;n++){
    const games=leagues.map(l=>l.get(id)?.rows.find(g=>g.n===n));
    if(games.length!==2||games.some(g=>!g?.starters))continue;
    const rivals=games.map((g,i)=>leagues[i].get(g.opp)?.rows.find(t=>t.n===n)?.starters);
    if(!rivals.every(Boolean))continue;
    covered++;
    for(const [p,x] of games[0].starters){
      if(games[1].starters.has(p))shared.push({n,p,x,y:games[1].starters.get(p)});
    }
    for(const i of [0,1]){
      const a=games[i],b=games[1-i];
      for(const [p,x] of a.starters){
        if(!rivals[1-i].has(p))continue;
        const y=rivals[1-i].get(p),base=a.x-x,against=b.y-y;
        // A tied game after removing the player is not a reversal.
        const swing=(a.x-a.y)*(base-a.y)<0&&(b.x-b.y)*(b.x-against)<0;
        const pos=typeof boxes!=='undefined'?boxes?.players?.[p]?.[1]:null;
        const replay=swing&&x===y&&['QB','WR','RB','TE'].includes(pos);
        clashes.push({id,n,p,x,y,a,b,base,against,swing,replay});
      }
    }
  }
  return {shared,clashes,covered};
}

function crossSheet(y,w){
  const selected=(snapshots||[]).filter(s=>s.year===+y&&s.games?.length);
  if(!selected.length)return;
  const last=Math.min(...selected.map(s=>s.through));
  if(!last)return;
  const week=Number.isInteger(+w)&&+w>0&&+w<=last?+w:last;
  const leagues=selected.map(s=>crossLeague(s,week));
  const ids=[...new Set(leagues.flatMap(l=>[...l.keys()]))].sort((a,b)=>name(a).localeCompare(name(b)));
  const people=ids.map(id=>{
    const teams=leagues.map(l=>l.get(id)).filter(t=>t?.game);
    const games=teams.flatMap(t=>t.rows),now=teams.map(t=>t.game);
    const series=Array.from({length:week},(_,i)=>{
      const pair=games.filter(g=>g.n===i+1);
      if(pair.length!==2)return '—';
      return pair.some(g=>g.result==='T')?'T':String(pair.filter(g=>g.result==='W').length);
    });
    return {id,teams,games,series,...crossRecord(games),pf:sum(games,g=>g.x),
      field:crossField(games),now:crossField(now),score:sum(now,g=>g.x),
      ...crossConflicts(week,leagues,id)};
  }).filter(r=>r.teams.length);
  const dual=people.filter(r=>r.teams.length===2&&!r.series.includes('—'));
  const board=crossRank(dual,(a,b)=>crossCredit(b)-crossCredit(a)||crossCredit(b.field)-crossCredit(a.field));
  const clashes=board.flatMap(r=>r.clashes).sort((a,b)=>b.n-a.n);
  return {week,last,y:+y,people,board,clashes};
}

function crossReplays(sheet,id){
  return (sheet?.clashes||[]).filter(d=>d.replay)
    .sort((a,b)=>Number(b.id===id)-Number(a.id===id)||b.n-a.n||Number(b.id==='bennyg')-Number(a.id==='bennyg'));
}
function crossResults(d,v){
  const game=(g,x,y)=>{
    const result=crossResult(x,y);
    return `<div><span>${labels[g.league]} · vs ${name(g.opp)}</span>
      <strong>${crossScore(x)} <i>/</i> ${crossScore(y)}</strong>
      <b class="cr-${result}">${{W:'Win',L:'Loss',T:'Tie'}[result]} ${x>y?'+':x<y?'−':''}${crossScore(Math.abs(x-y))}</b></div>`;
  };
  return game(d.a,d.base+v,d.a.y)+game(d.b,d.b.x,d.against+v);
}
function crossReplayBody(d){
  const low=d.a.y-d.base,high=d.b.x-d.against,mid=Math.round((low+high)/2);
  const min=Math.min(0,d.x-400,low-200,high-200),max=Math.max(3000,d.x+400,low+500,high+500);
  const presets=[[0,'Zero'],[mid,crossScore(mid)],[d.x,'Actual '+crossScore(d.x)]];
  return `<div id="cr-scores" class="cr-scores" aria-live="polite">${crossResults(d,d.x)}</div>
    <label for="cr-slider">Player points <output id="cr-value" for="cr-slider">${crossScore(d.x)}</output></label>
    <input type="range" id="cr-slider" min="${min}" max="${max}" step="1" value="${d.x}" aria-valuetext="${crossScore(d.x)} points">
    <div id="cr-presets">${presets.map(([v,text])=>`<button type="button" data-cr-value="${v}" aria-pressed="${v===d.x}">${text}</button>`).join('')}</div>
    <p>${name(d.id)} needs more than <b>${crossScore(low)}</b> in ${labels[d.a.league]} and less than <b>${crossScore(high)}</b> in ${labels[d.b.league]}. ${low+1<high?'Try the middle score for two wins.':'No score wins both games.'}</p>`;
}
function crossReplayHTML(rows){
  if(!rows.length)return '';
  return `<section class="cr-replay" aria-label="Double Agent replay">
    <div class="cr-stamp"><strong>Double Agent</strong><span>What if?</span></div>
    <select id="cr-pick" aria-label="Choose a week, owner and player">${rows.map((d,i)=>`<option value="${i}">W${d.n} · ${name(d.id)} / ${esc(playerName(d.p))}</option>`).join('')}</select>
    <div id="cr-replay-body">${crossReplayBody(rows[0])}</div>
    <small>Change one player’s points in both games. All other scores stay fixed.</small>
  </section>`;
}
function doubleReplay(y,w,id){
  return crossReplayHTML(crossReplays(crossSheet(y,w),id));
}
function bindDoubleReplay(y,w,id){
  const pick=$('cr-pick'),body=$('cr-replay-body');
  if(!pick||!body)return;
  const rows=crossReplays(crossSheet(y,w),id);
  if(!rows.length)return;
  const change=()=>{
    const d=rows[Number(pick.value)]||rows[0];
    body.innerHTML=crossReplayBody(d);
    const slider=$('cr-slider'),presets=$('cr-presets'),value=$('cr-value'),scores=$('cr-scores');
    if(!slider||!presets||!scores||!value)return;
    slider.oninput=()=>{
      const v=Number(slider.value);
      scores.innerHTML=crossResults(d,v);
      value.value=crossScore(v);
      slider.setAttribute('aria-valuetext',value.value+' points');
      for(const b of presets.querySelectorAll('button'))b.setAttribute('aria-pressed',String(+b.dataset.crValue===v));
    };
    presets.onclick=e=>{
      const b=e.target.closest('button[data-cr-value]');
      if(!b)return;
      slider.value=b.dataset.crValue;
      slider.oninput();
    };
  };
  pick.onchange=change;
  change();
}

function crossNext(t){
  const {s,id,game:g}=t,l=s.league,y=s.year,n=g.n+1;
  const next=s.games.find(([v,a,b])=>v===n&&(a===id||b===id));
  if(next)return `Week ${n} · vs ${name(next[1]===id?next[2]:next[1])}`;
  const bracket=postseason?.seasons?.find(p=>p.year===y&&p.league===l&&p.firstWeek===n);
  if(!bracket)return '';
  for(const [key,label] of [['winners','Championship'],['losers','Consolation']]){
    const match=bracket[key]?.find(m=>[m.a,m.b].includes(id));
    if(!match)continue;
    const opp=match.a===id?match.b:match.a;
    return `<a href="#playoffs/${l}/${y}/${key==='winners'?'championship':'consolation'}">${label} · Week ${n} ${match.round>1?'bye':opp?'vs '+name(opp):'opponent pending'}</a>`;
  }
  return '';
}
function crossActivity(g,y){
  const moves=typeof office!=='undefined'?office?.seasons?.find(s=>s.league===g.league&&s.year===y)?.moves:null;
  if(!moves)return '';
  const week=moves.filter(m=>m.owner===g.id&&m.week===g.n);
  const types={trade:'Trade',free_agent:'Free agent',waiver:'Waiver',commissioner:'Commissioner'};
  const list=(players,label)=>players?.length?' · '+label+' '+players.map(crossPlayer).join(', '):'';
  if(!week.length)return '<p class="fine">No roster moves recorded this week.</p>';
  return `<details><summary>${week.length} roster move${week.length===1?'':'s'} in Week ${g.n}</summary>
    ${week.map(m=>`<p class="fine">${esc(m.date)} · ${types[m.type]||'Move'}${list(m.adds,'in')}${list(m.drops,'out')}</p>`).join('')}
    <a href="#office/${g.league}/review/${y}/${g.id}">Season review →</a></details>`;
}
function crossTeam(t){
  const {id,game:g,rank,prev,s,rows}=t,{league:l,year:y}=s;
  const model=lineups?.seasons?.find(v=>v.league===l&&v.year===y)?.owners?.[id]?.[g.n-1];
  const lead=g.starters&&[...g.starters].sort((a,b)=>b[1]-a[1])[0];
  const margin=Math.abs(g.x-g.y);
  const delta=!prev?'':prev===rank?' · same':prev>rank?' ↑ '+(prev-rank):' ↓ '+(rank-prev);
  const max=Math.max(1,...rows.map(r=>r.x));
  const label={W:'Win',L:'Loss',T:'Tie'}[g.result];
  const gameLink=r=>r.starters?`#box/${l}/${y}/${r.n}/${id}`:`#recaps/${l}/${y}/${r.n}`;
  return `<article class="box cr-team">
    <div class="cr-pair">${badge(l)}<a href="${gameLink(g)}">${g.starters?'Box score':'Week recap'} →</a></div>
    <h2>${label} ${margin?'by '+crossScore(margin):'at '+crossScore(g.x)} vs <a href="#compare/${id}/${g.opp}/${l}">${name(g.opp)}</a></h2>
    <div class="cr-pair"><strong class="cr-total">${crossScore(g.x)} <span>– ${crossScore(g.y)}</span></strong><span class="cr-position">#${g.field.l+1} this week</span></div>
    <div class="cr-stats">${stat('Record',wl(t))}${stat('Standing','#'+rank+delta)}${stat('Week all-play',wl(g.field))}</div>
    ${lead?`<p>Top starter · <b>${crossPlayer(lead[0])}</b> scored ${crossScore(lead[1])}.</p>`:''}
    ${model?`<p>Starters scored ${fixed(model[0])} of <a href="#lineups/${l}/${y}">${fixed(model[1])} modeled points</a>.</p>`:''}
    <div class="cr-bars">${rows.map(r=>{
      const text=`Week ${r.n} · ${r.result} ${crossScore(r.x)} vs ${name(r.opp)} ${crossScore(r.y)}`;
      return `<a href="${gameLink(r)}" title="${text}" aria-label="${text}"><i class="cr-bar${r.result}" style="height:${Math.max(3,100*r.x/max).toFixed(2)}%">${r.result}</i>${r.n}</a>`;
    }).join('')}</div>
    <details><summary>${crossScore(t.pf)} points · ${wl(t.field)} season all-play</summary>
    ${table(['Week','Opponent','Score','All-play'],rows.map(r=>tr(`<a href="${gameLink(r)}">${r.n}</a>`,name(r.opp),`${r.result} ${crossScore(r.x)}–${crossScore(r.y)}`,wl(r.field))))}</details>
    ${crossActivity(g,y)}
    <div class="cr-pair cr-next"><span>${crossNext(t)}</span>${owner(id,l)}</div>
  </article>`;
}
function crossConflictsView(sheet,r){
  const {week,y,clashes,board}=sheet;
  const total=sum(board,t=>t.covered);
  if(!total)return '';
  const replay=crossReplays(sheet,r.id);
  const count=rows=>new Set(rows.map(d=>d.id+'-'+d.n)).size;
  const conflict=d=>`<li><b>${crossPlayer(d.p)}</b> · ${crossScore(d.x)} for ${name(d.id)} in ${labels[d.a.league]} and ${crossScore(d.y)} for <a href="#box/${d.b.league}/${y}/${d.n}/${d.b.opp}">${name(d.b.opp)}</a> in ${labels[d.b.league]}.${d.swing?' A zero flips both results.':''}</li>`;
  const shared=d=>`<li><b>${crossPlayer(d.p)}</b> · ${crossScore(d.x)} Dynasty / ${crossScore(d.y)} Redraft</li>`;
  const current=r.clashes.filter(d=>d.n===week),echo=r.shared.filter(d=>d.n===week);
  const both=r.teams.length===2;
  const history=[...r.clashes,...r.shared].sort((a,b)=>b.n-a.n);
  const scope=r.covered===week?'weeks':'weeks with complete starter lists';
  return section('Playing against yourself')+
    `<div class="cr-focus"><article class="box cr-story">
      ${both?`${kicker(name(r.id)+' · Week '+week)}
        <h3>Opposing starters</h3><ul>${current.map(conflict).join('')||'<li>No matching starters recorded this week.</li>'}</ul>
        <h3>On both teams</h3><ul>${echo.map(shared).join('')||'<li>No player recorded a start on both teams this week.</li>'}</ul>
        <details><summary>${r.clashes.length} conflicts across ${count(r.clashes)} of ${r.covered} ${scope}</summary>
          <ul>${history.map(d=>`<li><a href="${crossPath(y,d.n,r.id)}">W${d.n}</a> · ${crossPlayer(d.p)} · ${d.a?'against '+name(d.b.opp):'on both teams'} · ${crossScore(d.x)} ${d.a?labels[d.a.league]:'Dynasty'} / ${crossScore(d.y)} ${d.b?labels[d.b.league]:'Redraft'}</li>`).join('')}</ul>
        </details>`:`<p>${name(r.id)} played in ${labels[r.teams[0].s.league]} only. Here’s how the shared owners fared.</p>`}
      <div class="cr-context">${kicker('Across both leagues · through Week '+week)}
        <p>${clashes.length} player conflicts in <b>${count(clashes)} of ${total}</b> shared owner-weeks (${pct(count(clashes),total)}). A conflict means an owner started a player they also faced.</p>
        ${replay.length?`<p>Try ${replay.length} individual swings across ${count(replay)} owner-weeks. A zero would reverse both results in each example. The slider excludes kickers, defenses and unequal player scores.</p>`:''}
      </div>
    </article>${crossReplayHTML(replay)}</div>`;
}

function crossBoard(sheet,r){
  const {board,y,week}=sheet;
  if(!board.length)return '';
  const heat=board.slice().sort((a,b)=>crossCount(b,'2')-crossCount(a,'2')||a.rank-b.rank);
  const hasTies=board.some(t=>t.t);
  const key={'2':'Sweep','1':'Split','0':'Two losses',T:'Includes a tie'};
  const ownerLink=t=>`<a class="owner" href="${crossPath(y,week,t.id)}">${name(t.id)}</a>`;
  const weekRanks=board.slice().sort((a,b)=>crossCredit(b.now)-crossCredit(a.now));
  const positions=board.map(t=>{
    const weekRank=weekRanks.findIndex(p=>crossCredit(p.now)===crossCredit(t.now))+1;
    const ranks=t.teams.map(u=>`#${u.rank}`).join(' / ');
    return `<tr${t===r?' class="cr-current"':''}><td>${t.rank}</td><td>${ownerLink(t)}</td><td><b>${wl(t)}</b></td><td>${wl(t.field)}</td>
      <td>${ranks}</td><td>${crossScore(t.pf)}</td><td>${crossScore(t.score)}</td><td>#${weekRank} · ${wl(t.now)}</td></tr>`;
  });
  const leaders=board.filter(t=>t.rank===1);
  const sweeps=crossCount(heat[0],'2');
  const sweepLeaders=heat.filter(t=>crossCount(t,'2')===sweeps);
  return section('Jet Lag Championship')+
    `<p class="fine">Unofficial regular-season race for the ${board.length} owners in both leagues through Week ${week}. Combined wins decide rank, then combined all-play wins. Each tie is worth half a win in both measures. Equal totals share a rank.</p>
    <section class="box cr-board">
      <div class="cr-banner">${icon('trophy')}<strong>${leaders.map(t=>name(t.id)).join(' &amp; ')} · ${wl(leaders[0])}</strong><span>${wl(leaders[0].field)} vs the field</span></div>
      ${table(['#','Owner','Record','All-play','Dyn / Red rank','Points','W'+week+' pts','W'+week+' all-play'],positions)}
    </section>
    <p class="tableNote">Points add both scores for reference. Weekly all-play ranks compare the combined records against each league’s field.</p>`+
    section('Sweeps and splits')+
    `<p class="fine">${sweeps?'Most sweeps · '+sweepLeaders.map(t=>name(t.id)).join(', ')+' ('+sweeps+'). ':''}Select a week to open that owner’s report.</p>
    <div class="box cr-heat">
      <div class="cr-key">${['2','1','0',...(hasTies?['T']:[])].map(v=>`<span><b class="cr-h${v}">${v}</b>${key[v]}</span>`).join('')}</div>
      <div class="cr-grid" style="--weeks:${week}">
        <b>Owner</b>${heat[0].series.map((_,i)=>`<span>${i+1}</span>`).join('')}<b>2 / 1 / 0</b>
        ${heat.map(t=>`<b${t===r?' class="cr-current"':''}>${ownerLink(t)}</b>${t.series.map((v,i)=>{
          const label=`${name(t.id)} · Week ${i+1} · ${key[v]}`;
          return `<a class="cr-h${v}" title="${label}" aria-label="${label}" href="${crossPath(y,i+1,t.id)}">${v}</a>`;
        }).join('')}<b>${['2','1','0'].map(v=>crossCount(t,v)).join(' / ')}</b>`).join('')}
      </div>
    </div>`;
}
function crossCount(r,v){
  return r.series.filter(k=>k===v).length;
}

function crossManagers(sheet,r){
  const {people,week,y}=sheet;
  return section('Manager rankings','analytics/both/power/'+y,'Power rankings →')+
    `<p class="fine">Regular-season standings through Week ${week}, ordered by wins with half credit for ties, then points. Efficiency compares actual starter points to the best modeled lineup. The model may include reserve or taxi players.</p>
    <div class="split">${formats.map(l=>{
      const rows=people.flatMap(p=>p.teams).filter(t=>t.s.league===l).sort((a,b)=>a.rank-b.rank);
      if(!rows.length)return '';
      const moves=typeof office!=='undefined'?office?.seasons?.find(s=>s.league===l&&s.year===y)?.moves:null;
      const model=lineups?.seasons?.find(s=>s.league===l&&s.year===y)?.owners;
      return `<article class="box cr-managers"><div class="cr-pair">${badge(l)}<a href="#office/${l}/review/${y}/${r.id}">Recipient points →</a></div>
        ${table(['#','Owner','W–L','Points','All-play','Eff.',...(moves?['Moves']:[])],rows.map(t=>{
          const lineup=model?.[t.id]?.slice(0,week);
          const efficiency=lineup?.length===week?pct(sum(lineup,g=>crossCents(g[0])),sum(lineup,g=>crossCents(g[1]))):'—';
          const activity=moves?.filter(m=>m.week<=week&&m.owner===t.id);
          return tr(t.rank,`<a class="owner" href="${crossPath(y,week,t.id)}">${name(t.id)}</a>`,wl(t),crossScore(t.pf),wl(t.field),efficiency,
            ...(activity?[`<a href="#office/${l}/review/${y}/${t.id}">${activity.length}</a>`]:[]));
        }))}
      </article>`;
    }).join('')}</div>`;
}
function crossBand(points){
  return Math.min(6,Math.max(0,Math.floor(points/10)-9));
}
function crossBands(y,w){
  const list=games.filter(g=>g.year<y||g.year===y&&g.week<=w);
  const ranges=['Under 100','100–109','110–119','120–129','130–139','140–149','150+'];
  return formats.map(l=>{
    const buckets=ranges.map(label=>({label,w:0,n:0}));
    const rows=list.filter(g=>g.league===l);
    for(const {x,y} of rows){
      for(const [a,b] of [[x,y],[y,x]]){
        const k=crossBand(a);
        buckets[k].n++;
        if(a>b)buckets[k].w++;
      }
    }
    return {l,buckets,n:rows.length,first:Math.min(...rows.map(g=>g.year))};
  }).filter(v=>v.n);
}
function crossRates(sheet,r){
  const bands=crossBands(sheet.y,sheet.week);
  return section('How safe is 130?')+
    `<p class="fine">Wins by team score across ${sum(bands,v=>v.n)} regular-season games through ${sheet.y} Week ${sheet.week}. Each matchup contributes two scores. Ties count as games without a win. Scoring rules vary by season.</p>
    <div class="split">${bands.map(({l,buckets,first})=>{
      const g=r.teams.find(t=>t.s.league===l)?.game;
      return `<article class="box cr-rates"><div class="cr-pair">${badge(l)}<small>Since ${first}</small></div>
        ${buckets.map((b,i)=>`<div class="cr-band${g&&crossBand(g.x/100)===i?' cr-current':''}">
          <b>${b.label}</b><i><span style="width:${b.n?pct(b.w,b.n):'0%'}"></span></i><strong>${pct(b.w,b.n)}</strong><span>${b.w}/${b.n}</span></div>`).join('')}
        ${g?`<small>Highlighted · ${name(r.id)} scored ${crossScore(g.x)} in Week ${g.n}.</small>`:''}
      </article>`;
    }).join('')}</div>${review(games.filter(g=>g.year<sheet.y||g.year===sheet.y&&g.week<=sheet.week))}`;
}

function crossState(y,w,id){
  const years=yearOptions('both').filter(([n])=>snapshots.some(s=>s.year===n&&s.through));
  const sheet=crossSheet(years.some(([n])=>n===+y)?+y:years[0]?.[0],w);
  if(!sheet?.people.length)return;
  const r=sheet.people.find(p=>p.id===id);
  return {years,sheet,r};
}
function crossView(f,y,w,id){
  const state=crossState(y,w,id);
  if(!state)return title('Jet Lag Football','My week')+empty('No regular-season scores available yet.');
  const {years,sheet,r}=state,{people,last,week}=sheet;
  const who=people.map(t=>[t.id,owners[t.id]?.owner||t.id]);
  const done=typeof recapState==='function'?recapState('both',sheet.y).last:last;
  const limit=typeof wkOwnerPost==='function'&&done>=14?Math.min(17,done+1):done;
  const n=Number.isInteger(+w)&&+w>=1&&+w<=limit?+w:done;
  if(!r){
    return `<section class="cr-page">${title(sheet.y+' · Week '+n,'My week','Choose your team to see your scores and matchups.')}
      <div class="cr-pick-team box">${who.map(([key,label])=>`<a href="${crossPath(sheet.y,n,key)}">${esc(label)}</a>`).join('')}</div>
      <p class="tableNote">Want to skip this step next time? Save your team on <a href="#home">Home</a>.</p></section>`;
  }
  const combined=r.teams.length===2;
  if(n>14)return wkOwnerPost(state,n,done);
  const weeks=Array.from({length:limit},(_,i)=>[limit-i,'Week '+(limit-i)+(limit-i>done?' preview':'')]);
  const outcome=combined?({'2':'A sweep','1':'A split','0':'Two losses',T:'A tie on the board'})[r.series[week-1]]:labels[r.teams[0].s.league];
  return `<div class="cr-page">
    <div class="cr-intro">${title(sheet.y+' · Week '+week,'My week')}
      <div class="cr-filters">${choose('Owner','cr-owner',who,r.id)}${choose('Season','cr-year',years,sheet.y)}${choose('Week','cr-week',weeks,week)}</div>
    </div>
    <div class="cr-head"><div>${kicker(outcome)}<h2>${name(r.id)}</h2></div>
      ${stat('Week points',crossScore(r.score))}${stat('Week all-play',wl(r.now))}
      ${stat('Season record',wl(r))}${r.rank?stat('Jet Lag rank','#'+r.rank+' / '+sheet.board.length):stat('League rank','#'+r.teams[0].rank)}
    </div>
    <div class="split">${r.teams.map(crossTeam).join('')}</div>
    <p class="tableNote">All-play compares a score with every other team in that league. Arrows show movement since last week. <a href="#recaps/both/${sheet.y}/${week}">Read the Week ${week} issue →</a></p>
    ${crossConflictsView(sheet,r)}${crossBoard(sheet,r)}${crossManagers(sheet,r)}${crossRates(sheet,r)}
  </div>`;
}
function bindCross(f,y,w,id){
  const who=$('cr-owner'),season=$('cr-year'),week=$('cr-week');
  if(!who||!season||!week)return;
  const state=crossState(y,w,id);
  if(!state?.r)return;
  who.onchange=season.onchange=week.onchange=()=>{
    const next=crossState(season.value,week.value,who.value);
    if(next){
      const n=+week.value>14?week.value:next.sheet.week;
      location.hash=next.r?crossPath(next.sheet.y,n,next.r.id):`#cross/both/${next.sheet.y}/${n}/choose`;
    }
  };
  bindDoubleReplay(state.sheet.y,state.sheet.week,state.r.id);
}
