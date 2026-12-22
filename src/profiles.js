'use strict';

// Long-term ranks use the same completed seasons and eligibility rule as league honors.
function profileRanks(f) {
  const min=Math.ceil(completed.filter(s=>inFormat(s,f)).length/2);
  const pool=teams.map(({id})=>{
    const r=stats(entries(id,f));
    const score=r.n?50*r.wins+20*r.playoffs/r.n+15*r.podium/r.n+15*r.rings/r.n:0;
    return {id,...r,score:Math.round(score*100)/100};
  }).filter(t=>t.n>0&&t.n>=min).sort((a,b)=>b.score-a.score||name(a.id).localeCompare(name(b.id)));
  pool.forEach(t=>{t.rank=1+pool.filter(o=>o.score>t.score).length;});
  return {min,pool};
}

// Canonical, owner-first rows for regular season analysis. A missing week breaks a run.
function profileLog(id,f) {
  return games.filter(g=>inFormat(g,f)&&(g.a===id||g.b===id))
    .map(g=>g.a===id?g:{...g,a:id,b:g.a,x:g.y,y:g.x})
    .sort((a,b)=>a.year-b.year||a.league.localeCompare(b.league)||a.week-b.week);
}
function profileRuns(log) {
  const best={W:null,L:null};
  let run,prev;
  for(const g of log) {
    const mark=g.x===g.y?'T':g.x>g.y?'W':'L';
    if(!prev||g.league!==prev.league||g.year!==prev.year||g.week!==prev.week+1||run.mark!==mark){
      run={mark,first:g,n:0};
    }
    run.n++;
    if(mark!=='T'&&run.n>(best[mark]?.n||0))best[mark]={...run,last:g};
    prev=g;
  }
  return best;
}
function profileRivals(log){
  const pairs=new Map();
  for(const g of log){
    if(!pairs.has(g.b))pairs.set(g.b,{id:g.b,w:0,l:0,t:0,n:0});
    const p=pairs.get(g.b);
    p.n++;
    p[g.x===g.y?'t':g.x>g.y?'w':'l']++;
    p.lead=p.w-p.l;
  }
  return [...pairs.values()].sort((a,b)=>b.n-a.n||Math.abs(a.lead)-Math.abs(b.lead)||name(a.id).localeCompare(name(b.id)));
}
const profileSeason = s=>season(s)+(s.year===2021?'*':'');
const profileRunLabel = r=>profileSeason(r.first)+' · W'+r.first.week+(r.n>1?'–'+r.last.week:'');
const profileCompare = (id,other,f)=>`compare/${id}/${other}/${f}`;
const profileRecap = g=>`recaps/${g.league}/${g.year}/${g.week}`;

function profileScoreNote(g){
  const snapshot=snapshots.find(s=>s.league===g.league&&s.year===g.year);
  const rule=snapshot?.adjustments?.find(([week,id])=>week===g.week&&id===g.a);
  return rule?' · Adjusted from '+fixed(rule[2]):'';
}
function profileBanner(id,f,rows,rank){
  const now=current.seasons.filter(s=>inFormat(s,f)).flatMap(s=>{
    const r=s.standings.find(t=>t.id===id);
    return r?[`<a href="#home/${s.league}">${badge(s.league)}<b>${wl(r)}</b><small>#${r.rank} · ${fixed(r.pf)} PF</small></a>`]:[];
  });
  const names=formats.filter(l=>f==='both'||f===l).map(l=>rows.find(r=>r.league===l&&r.teamName)).filter(Boolean);
  const first=rows.at(-1)?.year;
  return `<div class="pf-breadcrumb"><a href="#owners/${f}">← All owners</a><a href="#hall/${f}">Hall of Fame &amp; Shame →</a></div>
    <section class="pf-banner"><div class="pf-id">${face(id)}<div>
    ${kicker([first?'Debut '+first:'Owner',rank?'#'+rank.rank+' all-time':'',f==='both'?'Both leagues':labels[f]].filter(Boolean).join(' &nbsp; / &nbsp; '))}
    <h1>${name(id)}</h1></div></div>
    ${now.length?`<div class="pf-now">${kicker(year+' · Regular season')}<div>${now.join('')}</div></div>`:''}</section>
    <div class="pf-controls">${formatTabs('team/'+id,f)}<div>${names.map(r=>`<small>${profileSeason(r)} &nbsp; <b>${esc(r.teamName)}</b></small>`).join('')}</div></div>`;
}

function profileSeasons(rows,f,t) {
  const rings=rows.filter(r=>r.place===1);
  const best=Math.min(...rows.map(r=>r.place)),low=Math.max(...rows.map(r=>r.place));
  const finishes=place=>rows.filter(r=>r.place===place).map(profileSeason).join(' · ');
  const medal=(head,body)=>`<div><small>${head}</small><strong>${body}</strong></div>`;
  // A lower numerical finish draws a taller bar. One group per year keeps formats separate.
  const years=[...new Set(rows.map(r=>r.year))].reverse();
  const chart=years.map(y=>{
    const bars=rows.filter(r=>r.year===y).sort((a,b)=>a.league.localeCompare(b.league)).map(r=>
      `<span class="${r.league}" title="${profileSeason(r)} · #${r.place}" style="height:${(15-r.place)/14*100}%"><b>${r.place}</b></span>`).join('');
    return `<div><div>${bars}</div><small>${String(y).slice(-2)}</small></div>`;
  });
  return section('Completed seasons','history/'+f,'Season history')+
    metrics(stat('Record',wl(t),pct(t.w,t.w+t.l)+' wins'),stat('Titles',t.rings,t.n+' seasons'),
      stat('Playoffs',t.playoffs+' / '+t.n,pct(t.playoffs,t.n)),stat('Avg finish',fixed(t.avg),fixed(t.regular)+' regular season'))+
    `<div class="split pf-story"><section class="box pf-case">
      <h3>${icon('trophy')} <a href="#museum/${f}/room">Trophy cabinet</a></h3>
      <div class="pf-medals">${medal('Championships',t.rings)}${medal('Runner-up',rows.filter(r=>r.place===2).length)}${medal('Third place',rows.filter(r=>r.place===3).length)}</div>
      ${rings.map(r=>`<a href="#playoffs/${r.league}/${r.year}/championship" class="pf-cup">${icon('trophy')}<span><b>${profileSeason(r)}</b>
        <small>${esc(r.teamName)}</small>${r.finalsMVP?`<small>Finals MVP · ${esc(r.finalsMVP)}</small>`:''}</span></a>`).join('')||'<p class="fine">Still chasing the first championship.</p>'}
    </section>
    <section class="box pf-history"><h3>Final placement</h3>
      <p class="fine">${formats.filter(l=>rows.some(r=>r.league===l)).map(l=>`<span class="${l}">${labels[l]}</span>`).join('')} · Taller bars finish higher</p>
      <div class="pf-chart" aria-hidden="true">${chart.join('')}</div>
      <p class="pf-highlow"><b>Best · #${best}</b> ${finishes(best)}</p>
      ${best!==low?`<p class="pf-highlow"><b>Worst · #${low}</b> ${finishes(low)}</p>`:''}
    </section></div>`;
}

function profileWeekly(id,f,log,rivals) {
  if(!log.length)return '';
  const runs=profileRuns(log);
  const most=rivals[0],lead=[...rivals].sort((a,b)=>b.lead-a.lead),ahead=lead[0],behind=lead.at(-1);
  const matchup=(label,p)=>`<a href="#${profileCompare(id,p.id,f)}"><span>${label}<strong>${name(p.id)}</strong></span><span>${wl(p)}<small>${p.n} game${p.n===1?'':'s'}</small></span></a>`;
  const streak=(label,r)=>r?`<a href="#${profileRecap(r.last)}"><span>${label}<strong>${r.n} game${r.n===1?'':'s'}</strong></span><small>${profileRunLabel(r)}</small></a>`:'';
  const bestGame=log.reduce((a,b)=>a.x>b.x?a:b);
  return section('Rivalries & streaks',profileCompare(id,most.id,f),'Compare owners')+
    `<p class="fine">Regular season · ${coverage(f)}. Streaks reset each season and stay within one league. Rivalry leads use wins minus losses.</p>`+
    review(log)+`<div class="split pf-duels">
    <div class="box">${matchup('Most meetings',most)}${ahead.lead>0?matchup('Largest lead',ahead):''}${behind.lead<0?matchup('Largest deficit',behind):''}</div>
    <div class="box">${streak('Winning streak',runs.W)}${streak('Losing streak',runs.L)}
      <a href="#${profileRecap(bestGame)}"><span>Highest score<strong>${fixed(bestGame.x)}</strong></span>
      <span>vs ${name(bestGame.b)}<small>${season(bestGame)} · W${bestGame.week}${profileScoreNote(bestGame)}</small></span></a>
    </div></div>
    <details class="box pf-fold"><summary>All opponents · ${rivals.length}</summary>
    ${table(['Opponent','W–L','Games'],rivals.map(p=>tr(`<a class="owner" href="#${profileCompare(id,p.id,f)}">${name(p.id)}</a>`,wl(p),p.n)))}</details>`;
}

function profileActivity(id,f) {
  const drafts=snapshots.filter(s=>inFormat(s,f)).map(s=>({
    league:s.league,year:s.year,picks:s.draft.filter(p=>p[2]===id).sort((a,b)=>a[0]-b[0])
  })).filter(s=>s.picks.length);
  const n=sum(drafts,s=>s.picks.length);
  const swaps=deals.filter(t=>inFormat(t,f)&&t.got[id]);
  if(!n&&!swaps.length)return '';
  const more=(path,text)=>`<a class="owner" href="#${path}/${f}/all/${id}">${text} →</a>`;
  return section('Drafts & trades')+`<p class="fine">First selections and recent trades · ${coverage(f)}</p>
    <div class="split pf-moves">
    <section class="box"><h3>${n} picks</h3>
      ${drafts.slice(0,3).map(s=>{
        const [pick,,,player,pos]=s.picks[0];
        return `<p><small>${season(s)} · #${pick}</small><a class="owner" href="#assets/${s.league}/grades/${s.year}/${id}/career/${pick}">${esc(player)}</a> · ${esc(pos)}</p>`;
      }).join('')}
      ${more('draft','Draft history')}</section>
    <section class="box"><h3>${swaps.length} trades</h3>
      ${swaps.slice(0,3).map(t=>`<p><small>${labels[t.league]} · <a href="#assets/${t.league}/tree/${encodeURIComponent(t.id)}">${day(t.date)} →</a></small>Received <b>${t.got[id].map(x=>Array.isArray(x)?x[0]+' R'+x[1]+' ('+name(x[2])+')':esc(x)).join(', ')}</b></p>`).join('')||'<p class="fine">No trades in this archive.</p>'}
      ${more('verdicts','Trade record')} &nbsp; ${more('trades','Trade history')}</section></div>`;
}

function profileView(id,f='both'){
  if(!Object.hasOwn(owners,id))return ownerList(f);
  const rows=entries(id,f),t=stats(rows),log=profileLog(id,f),rivals=profileRivals(log);
  const rank=profileRanks(f).pool.find(r=>r.id===id);
  const results=section('Season results','playoffs/'+f,'Playoff history')+
    `<section class="box profileTable">${table(['Season','Record','Reg. rank','Finish'],rows.map(r=>
      tr(`${profileSeason(r)}<small>${esc(r.teamName)}</small>`,`${r.wins}–${r.losses}`,r.regularSeasonRank,`<b>${r.place===1?icon('trophy'):''}${r.place}</b>`)))}</section>`;
  return profileBanner(id,f,rows,rank)+
    `<div class="jumpLinks">${valid(id)?`<a href="#museum/${f}/ratings/${id}">GM report card</a>`:''}<a href="#museum/${f}/cards/all/${id}">Owner card</a><a href="#museum/${f}/names/all/${id}">Team names</a>${valid(id)?`<a href="#cross/both/${year}/latest/${id}">My week</a><a href="#wrapped/${f}/${year}/${id}">Jet Lag Wrapped</a><a href="#legends/${f}/lineup/${year}/${id}">All-time lineup</a><a href="#charts/${f}/career/${year}/${id}">Career charts</a>`:''}</div>`+
    (rows.length?profileSeasons(rows,f,t):empty('No completed '+labels[f]+' seasons for this owner.'))+
    profileWeekly(id,f,log,rivals)+profileActivity(id,f)+
    (rows.length?results:'')+
    (rows.some(r=>r.year===2021)?'<p class="tableNote">* The 2021 seasons retain the asterisk from the original league records.</p>':'');
}

function hallRecords(f){
  const seasons=completed.filter(s=>inFormat(s,f));
  const rows=seasons.flatMap(s=>s.results.map(r=>({...r,id:r.teamId,league:s.league,year:s.year,size:s.results.length})));
  const careers=teams.map(({id})=>{
    const career=rows.filter(r=>r.id===id);
    const log=profileLog(id,f);
    return {id,...stats(career),last:career.filter(r=>r.place===r.size).length,runs:profileRuns(log),
      lead:profileRivals(log).filter(p=>p.lead>0).map(p=>({...p,from:id}))};
  }).filter(t=>t.n);
  const logs=games.filter(g=>inFormat(g,f)).flatMap(g=>[g,{...g,a:g.b,b:g.a,x:g.y,y:g.x}]);
  const playoffs=typeof playoffGames==='function'?playoffGames().filter(g=>inFormat(g,f)&&!(g.place>1)):[];
  const group=(list,score,make)=>{
    if(!list.length)return [];
    const top=Math.max(...list.map(score));
    return list.filter(t=>score(t)===top).map(make);
  };
  const careerRecord=key=>group(careers,t=>t[key],t=>[name(t.id),t[key],t.n+' seasons','team/'+t.id+'/'+f]);
  const runRecord=mark=>group(careers.map(t=>t.runs[mark]).filter(Boolean),r=>r.n,r=>[name(r.first.a),r.n,profileRunLabel(r),profileRecap(r.last)]);
  const seasonRecord=(score,scoreText)=>group(rows,score,r=>[name(r.id),scoreText(r),profileSeason(r),'team/'+r.id+'/'+r.league]);
  const gameRecord=(list,score,scoreText,isPlayoff=false)=>group(list,score,g=>[name(g.a),scoreText(g),
    season(g)+' · W'+g.week+' vs '+name(g.b)+(isPlayoff?'':profileScoreNote(g)),isPlayoff?'playoffs/'+g.league+'/'+g.year:profileRecap(g)]);
  const fame=[
    ['Most championships',careerRecord('rings')],
    ['Best win percentage in a season',seasonRecord(r=>r.wins/(r.wins+r.losses),r=>r.wins+'–'+r.losses)],
    ['Longest winning streak',runRecord('W')],
    ['Highest weekly score',gameRecord(logs,g=>g.x,g=>fixed(g.x))],
    ['Biggest climb after the regular season',seasonRecord(r=>r.regularSeasonRank-r.place,r=>'#'+r.regularSeasonRank+' → #'+r.place)],
    ['Largest rivalry lead',group(careers.flatMap(t=>t.lead),p=>p.lead,p=>[name(p.from),wl(p),'vs '+name(p.id),profileCompare(p.from,p.id,f)])]
  ];
  const shame=[
    ['Most last-place finishes',careerRecord('last')],
    ['Worst win percentage in a season',seasonRecord(r=>-r.wins/(r.wins+r.losses),r=>r.wins+'–'+r.losses)],
    ['Longest losing streak',runRecord('L')],
    ['Lowest weekly score',gameRecord(logs,g=>-g.x,g=>fixed(g.x))],
    ['Biggest slide after the regular season',seasonRecord(r=>r.place-r.regularSeasonRank,r=>'#'+r.regularSeasonRank+' → #'+r.place)],
    ['Highest score in a loss',gameRecord(logs.filter(g=>g.x<g.y),g=>g.x,g=>fixed(g.x))]
  ];
  if(playoffs.length){
    const winners=playoffs.map(g=>g.a===g.winner?g:{...g,a:g.b,b:g.a,x:g.y,y:g.x});
    fame.push(['Largest playoff win',gameRecord(winners,g=>Math.round((g.x-g.y)*100),g=>'+'+fixed(g.x-g.y),true)]);
    shame.push(['Narrowest playoff loss',gameRecord(winners.map(g=>({...g,a:g.b,b:g.a,x:g.y,y:g.x})),g=>Math.round((g.x-g.y)*100),g=>fixed(g.x-g.y),true)]);
  }
  if(typeof poUpsets==='function'){
    const upsets=poUpsets(f);
    const upset=(t,win)=>[name(win?t.winner:t.loser),'#'+(win?t.low:t.top),
      profileSeason(t.s)+' vs #'+(win?t.top:t.low)+' '+name(win?t.loser:t.winner),
      'playoffs/'+t.s.league+'/'+t.s.year+'/championship'];
    if(upsets.length){
      fame.push(['Largest playoff upset by rank',group(upsets,t=>t.gap,t=>upset(t,true))]);
      shame.push(['Largest upset conceded by rank',group(upsets,t=>t.gap,t=>upset(t,false))]);
    }
  }
  if(typeof assetGrades==='function'){
    const grades=snapshots.filter(s=>inFormat(s,f)).flatMap(s=>
      assetGrades(s).filter(p=>Number.isFinite(p.delta)).map(p=>({...p,year:s.year,league:s.league})));
    const pick=p=>[esc(p.player),signed(p.delta),season(p)+' · #'+p.pick+' by '+name(p.owner),
      'assets/'+p.league+'/grades/'+p.year+'/'+p.owner+'/original'];
    if(grades.length){
      fame.push(['Draft steal · points above benchmark',group(grades,p=>Math.round(p.delta*100),pick)]);
      shame.push(['Draft bust · points below benchmark',group(grades,p=>-Math.round(p.delta*100),pick)]);
    }
  }
  const swaps=deals.filter(t=>inFormat(t,f)&&Object.keys(t.got).length===2).map(t=>{
    const [a,b]=Object.keys(t.got).sort((i,j)=>t.got[j].length-t.got[i].length);
    return {...t,a,b,x:t.got[a].length,y:t.got[b].length};
  });
  if(swaps.length){
    const deal=t=>[name(t.a)+' &amp; '+name(t.b),t.x+' for '+t.y,
      labels[t.league]+' · '+day(t.date),'assets/'+t.league+'/tree/'+encodeURIComponent(t.id)];
    fame.push(['Largest trade · players and picks',group(swaps,t=>t.x+t.y,deal)]);
    shame.push(['Most lopsided trade by asset count',group(swaps,t=>t.x-t.y,deal)]);
  }
  return {fame,shame};
}

function hallView(f='both') {
  const {min,pool}=profileRanks(f);
  const {fame,shame}=hallRecords(f);
  const panel=(head,kind,records)=>`<section class="box pf-hall ${kind}">
    <h2>${icon(kind==='fame'?'trophy':'medal')}${head}</h2>
    ${records.map(([label,list])=>`<section><h3>${label}</h3>
      ${list.map(([who,value,note,path])=>`<a href="#${path}"><span>${who}<small>${note}</small></span><b>${value}</b></a>`).join('')}</section>`).join('')}</section>`;
  return title('League honors','Hall of Fame &amp; Shame','Career and season records use completed seasons. Weekly records include the current regular season.')+
    formatTabs('hall',f)+
    `<div class="pf-sources"><span>Game logs · ${coverage(f)}</span><a href="#records/${f}">Record book →</a><a href="#playoffs/${f}">Playoff upsets →</a>
    <a href="#history/${f}">Season history →</a></div>`+review(games.filter(g=>inFormat(g,f)))+
    `<div class="split pf-wings">${panel('Hall of Fame','fame',fame)}${panel('Hall of Shame','shame',shame)}</div>
    <p class="tableNote">Streaks reset each season. Rivalry leads use wins minus losses. Playoff margins exclude placement games. Draft honors use the original grades, which compare draft-season points with nearby picks at the same position. Missing weeks can depress a grade. Trade counts give each player and pick one unit regardless of value. * The 2021 seasons retain the original asterisk.</p>`+
    section('All-time owner rankings','analytics/'+f,'Season analytics')+
    `<p class="fine">Minimum ${min} completed seasons. Each league counts separately. Owners tied to two decimal places share a rank.</p>
    <details class="box pf-fold"><summary>How the score works</summary>
    <p>Out of 100 points, up to 50 come from regular-season win percentage, 20 from top-six finishes, 15 from podiums and 15 from championships. Each finish rate uses all completed seasons for that owner. A championship counts in each of the three finish rates.</p></details>
    <div class="box pf-ranks">${table(['Owner','Win %','Playoffs','Top 3','Titles','Score'],pool.map(t=>tr(
      `<span class="pf-pos">${t.rank}</span>${owner(t.id,f)}`,pct(t.w,t.w+t.l),t.playoffs+'/'+t.n,t.podium,t.rings,
      `<i aria-hidden="true"><span style="width:${t.score}%"></span></i><b>${fixed(t.score)}</b>`)))}</div>`+
    section('Career honors','owners/'+f,'All owners')+awards(f);
}
