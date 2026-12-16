'use strict';

const formats = ['dynasty', 'redraft'];
const labels = {both:'Both', dynasty:'Dynasty', redraft:'Redraft'};
const leagueNames = {dynasty:'Rome Odunze Breakout Year?', redraft:'Jet lag so no'};
const pages = {home:'Home', owners:'Owners', compare:'Compare', records:'Records', analytics:'Analytics', trades:'Trades', draft:'Drafts', history:'History'};
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fixed = v => Number(v).toFixed(2);
const pct = (a,b) => b ? (100*a/b).toFixed(1)+'%' : '—';
const sum = (list,fn) => list.reduce((a,b)=>a+fn(b),0);
const signed = v => (v>0?'+':'')+fixed(v);
const season = (s) => `${s.year} ${labels[s.league]}`;
const day = s => new Date(s+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const wl = r => [r.w,r.l,...(r.t?[r.t]:[])].join('–');
const inFormat = (s,f) => f==='both'||s.league===f;
const empty = msg => `<p class="box empty">${msg}</p>`;
const kicker = text => `<p class="kicker">${text}</p>`;
const section = (title,link='',text='View all') => `<div class="line"><h2>${title}</h2>${link?`<a href="#${link}">${text} →</a>`:''}</div>`;
const title = (over,main,sub='') => `<div class="title">${kicker(over)}<h1>${main}</h1>${sub?`<p>${sub}</p>`:''}</div>`;
const stat = (label,val,sub='') => `<div><small>${label}</small><strong>${val}</strong>${sub?`<span>${sub}</span>`:''}</div>`;
const metrics = (...items) => `<div class="metrics box">${items.join('')}</div>`;
const table = (headers, rows) => `<div class="table"><table><thead><tr>${headers.map(t=>`<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const tr = (...cells) => `<tr>${cells.map(c=>`<td>${c}</td>`).join('')}</tr>`;
const tabs = (key,choices,url) => `<div class="tabs">${choices.map(c=>`<a href="#${url(c)}"${key===c?' aria-current="true"':''}>${esc(labels[c]||c)}</a>`).join('')}</div>`;
const formatTabs = (path,f) => tabs(f,['both',...formats],v=>`${path}/${v}`);
const choose = (label,attr,options,val) => `<label>${label}<select id="${attr}">${options.map(([k,v])=>`<option value="${esc(k)}"${String(k)===String(val)?' selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
const ownerChoices = (all=false) => [...(all?[['all','All owners']]:[]),...active.map(t=>[t.id,t.owner])];
const search = label=>`<label>Search<input type="search" placeholder="${label}" id="search" autocomplete="off"></label>`;

let teams, active, owners, history, completed, snapshots, current, year, games, deals;
function initialize(data) {
  teams=data.teams;
  owners=Object.fromEntries(teams.map(t=>[t.id,t]));
  active=teams.filter(t=>t.redraftActive||t.dynastyActive).sort((a,b)=>a.owner.localeCompare(b.owner));
  history=data.leagueHistory;
  completed=history.filter(s=>s.results.length).sort((a,b)=>b.year-a.year||a.league.localeCompare(b.league));
  current=data.current;
  year=current.seasons[0].year;
  snapshots=[...current.seasons,...data.archive].sort((a,b)=>b.year-a.year||a.league.localeCompare(b.league));
  games=snapshots.flatMap(({year,league,games})=>games.map(([week,a,b,x,y])=>({year,league,week,a,b,x,y})))
    .sort((a,b)=>b.year-a.year||b.week-a.week);
  deals=snapshots.flatMap(({year,league,trades})=>trades.map(t=>({...t,year,league}))).sort((a,b)=>b.date.localeCompare(a.date));
}
const name = id => esc(owners[id]?.owner||id);
const owner = (id,f='both') => `<a class="owner" href="#team/${id}/${f}">${name(id)}</a>`;
function entries(id,f) {
  return completed.filter(s=>inFormat(s,f)).flatMap(s=>s.results.filter(r=>r.teamId===id)
    .map(r=>({...r,year:s.year,league:s.league})));
}
function stats(rows){
  const n=rows.length, w=sum(rows,r=>r.wins), l=sum(rows,r=>r.losses);
  return {n,w,l, wins:w/(w+l||1), rings:rows.filter(r=>r.place===1).length,
    playoffs:rows.filter(r=>r.place<=6).length, podium:rows.filter(r=>r.place<=3).length,
    avg:sum(rows,r=>r.place)/(n||1),regular:sum(rows,r=>r.regularSeasonRank)/(n||1),
    delta:sum(rows,r=>r.regularSeasonRank-r.place)/(n||1)};
}
function pair(a,b,f){
  return games.filter(g=>inFormat(g,f)&&((g.a===a&&g.b===b)||(g.b===a&&g.a===b)))
    .map(g=>g.a===a?g:{...g,a,b,x:g.y,y:g.x});
}
const review = (list) => list.some(s=>s.year===2024&&s.league==='redraft')
  ? '<p class="notice">2024 Redraft is under review. Weekly results differ from three official records. <a href="#about">See details</a></p>':'';
function coverage(f){
  return formats.filter(l=>f==='both'||l===f).map(l=>{
    const ys=snapshots.filter(s=>s.league===l).map(s=>s.year);
    return `${labels[l]} ${Math.min(...ys)}–${Math.max(...ys)}`;
  }).join(' &nbsp; · &nbsp; ');
}
function standings(s){
  return `<section class="box standings"><div class="standhead ${s.league}">${kicker(labels[s.league]+' &nbsp; / &nbsp; Week '+s.through)}
    <h2>${leagueNames[s.league]}</h2></div>`+
    table(['#','Owner','W–L','PF','PA'],s.standings.map(t=>tr(t.rank,owner(t.id,s.league),`<b>${wl(t)}</b>`,fixed(t.pf),fixed(t.pa))))+'</section>';
}

// A simple engraved cup, with the league initials and football field markings.
const trophy=`<svg class="trophy" aria-hidden="true" viewBox="0 0 360 250" fill="none">
  <defs><linearGradient id="brass"><stop stop-color="#f7ab20"/><stop offset=".28" stop-color="#ffe598"/><stop offset=".52" stop-color="#ffcc42"/><stop offset="1" stop-color="#df8310"/></linearGradient>
  <pattern id="ticks" width="20" height="12" patternUnits="userSpaceOnUse"><path d="M1 0v9" stroke="#f8f5e8" stroke-opacity=".45" stroke-width="2"/></pattern></defs>
  <circle cx="180" cy="125" r="113" stroke="#8fb9ef" opacity=".26" stroke-dasharray="3 7"/>
  <circle cx="180" cy="125" r="97" fill="#204a77" stroke="#7699c0" stroke-opacity=".5"/>
  <g stroke="#9fc6ef" opacity=".34"><path d="M0 65h360M0 188h360M0 128h360"/></g>
  <path fill="url(#ticks)" d="M0 72h360v12H0zm0 96h360v12H0z"/>
  <g stroke="#ffd261" stroke-width="10" stroke-linejoin="round"><path d="M143 70H98Q100 122 149 129M217 70h45q-2 52-51 59"/></g>
  <path fill="url(#brass)" d="M122 54h116q-2 79-49 94l4 21 19 10v9h-64v-9l19-10 4-21q-47-15-49-94Z"/>
  <path fill="#fff4cb" opacity=".72" d="M132 60h12q1 56 24 76-33-14-36-76Z"/>
  <path fill="#132c4b" d="m180 74 7 15 17 2-13 12 4 17-15-9-15 9 4-17-13-12 17-2Z"/>
  <rect x="117" y="48" width="126" height="10" rx="4" fill="#ffe599"/>
  <path fill="#0b1d32" stroke="#ffcd4c" stroke-width="3" d="M139 187h82l5 21h-92Z"/>
  <text x="180" y="202" font-family="Arial" font-weight="900" font-size="11" letter-spacing="3" fill="#ffda77" text-anchor="middle">JET LAG</text>
  <path fill="#ffd464" d="m54 103 3 9 9 3-9 3-3 9-3-9-9-3 9-3zm248 18 3 9 9 3-9 3-3 9-3-9-9-3 9-3z"/>
</svg>`;

function home(){
  const finalists=completed.slice(0,2).map(s=>[s,s.results.find(r=>r.place===1)]);
  return `<section class="hero"><div>${kicker('Jet Lag &nbsp; / &nbsp; '+year+' season')}
    <h1>Two leagues.<br>One record book<span>.</span></h1>
    <p>Every finish since 2015. Every argument still open.</p>
    <a class="cta" href="#compare">Compare owners ↗</a><a class="more" href="#records">View records →</a></div>${trophy}</section>
    ${section(year+' standings','history','Season history')}
    <p class="fine">Regular season · Updated ${day(current.asOf)} · PF and PA are points for and against.</p>
    <div class="split">${current.seasons.map(standings).join('')}</div>
    ${section('Reigning champions','history','All champions')}<div class="split">${finalists.map(([s,r])=>`<div class="box champion">${kicker(season(s))}<h2>${owner(r.teamId,s.league)}</h2><p>${esc(r.teamName)}</p><small>Finals MVP · ${esc(r.finalsMVP)}</small></div>`).join('')}</div>
    ${section('League honors','owners','All owners')}${awards('both')}`;
}
function awards(f){
  const n=completed.filter(s=>inFormat(s,f)).length;
  const pool=teams.map(t=>({id:t.id,...stats(entries(t.id,f))})).filter(t=>t.n>=n/2);
  const cats=[
    ['Mr. GOAT','Best average finish',t=>-t.avg,t=>fixed(t.avg)],
    ['Mr. Winner Winner Chicken Dinner','Win percentage',t=>t.wins,t=>pct(t.w,t.w+t.l)],
    ['Mr. Playoff Perennial','Playoff appearances',t=>t.playoffs/t.n,t=>pct(t.playoffs,t.n)],
    ['Mr. Postseason','Places gained after the regular season',t=>t.delta,t=>signed(t.delta),t=>t.delta>0],
    ['Mr. Meltdown','Places lost after the regular season',t=>-t.delta,t=>signed(t.delta),t=>t.delta<0],
    ['Mr. Bust Down','Most rings',t=>t.rings,t=>t.rings,t=>t.rings>0],
    ['Mr. Podium','Top three finishes',t=>t.podium,t=>t.podium,t=>t.podium>0],
    ['Mr. No Clothes No Money No Hoes','Still chasing ring one',()=>0,()=>0,t=>!t.rings]
  ];
  return `<p class="fine">Completed seasons only · At least half the league seasons played · Win percentage uses total games.</p><div class="cards">`+
    cats.map(([h,sub,rank,value,filter=()=>true])=>{
      const rows=pool.filter(filter).sort((a,b)=>rank(b)-rank(a)).map(t=>`<li>${owner(t.id,f)}<b>${value(t)}</b></li>`);
      return `<article class="box award"><h3>${h}</h3><small>${sub}</small><ol>${rows.slice(0,3).join('')}</ol>${rows.length>3?`<details><summary>View ${rows.length-3} more</summary><ol>${rows.slice(3).join('')}</ol></details>`:''}</article>`;
    }).join('')+'</div>';
}

function ownerList(f){
  const rows=teams.map(t=>({id:t.id,...stats(entries(t.id,f))})).filter(t=>t.n)
    .sort((a,b)=>b.rings-a.rings||a.avg-b.avg);
  return title('Career totals','Owners','Completed seasons, ordered by titles and average finish.')+formatTabs('owners',f)+
    `<section class="box">${table(['Owner','Titles','W–L','Win %','Seasons','Avg finish'],rows.map(t=>tr(owner(t.id,f),t.rings,wl(t),pct(t.w,t.w+t.l),t.n,fixed(t.avg))))}</section>`+
    section('League honors')+awards(f);
}
function teamPage(id,f){
  const rows=entries(id,f), t=stats(rows);
  const now=current.seasons.filter(s=>inFormat(s,f)).map(s=>[s,s.standings.find(r=>r.id===id)]).filter(x=>x[1]);
  const currentRows=now.map(([s,r])=>`<strong>${season(s)}</strong> &nbsp; ${wl(r)} · #${r.rank} regular season`).join(' &nbsp; / &nbsp; ');
  const top=title('<a href="#owners/'+f+'">← Owners</a>',name(id))+formatTabs(`team/${id}`,f)+
    (now.length?`<p class="strip">${currentRows}</p>`:'');
  if(!rows.length)return top+empty(`No completed ${labels[f]} seasons for this owner.`);
  const chart=rows.slice().reverse().map(r=>`<div class="finish"><b>${r.place}</b><i style="height:${15+(14-r.place)*7}px"></i><small>${r.year} ${r.league[0].toUpperCase()}</small></div>`).join('');
  return top+section('Completed seasons')+
    metrics(stat('Record',wl(t),pct(t.w,t.w+t.l)+' wins'),stat('Titles',t.rings,t.n+' seasons'),
    stat('Playoffs',`${t.playoffs} / ${t.n}`,pct(t.playoffs,t.n)),stat('Avg finish',fixed(t.avg),fixed(t.regular)+' regular season'))+
    `<section class="box plot"><h3>Final placement</h3><small>Taller bars indicate better finishes. D is Dynasty and R is Redraft.</small><div class="chart">${chart}</div></section>`+
    section('Season results',active.some(a=>a.id===id)?`compare/${id}/${id==='noah'?'bennyg':'noah'}/${f}`:'','Compare owner')+
    `<section class="box">${table(['Season','Record','Reg. rank','Finish'],rows.map(r=>tr(`${season(r)}<small>${esc(r.teamName)}</small>`,`${r.wins}–${r.losses}`,r.regularSeasonRank,`<b>${r.place===1?'🏆 ':''}${r.place}</b>`)))}</section>`;
}

function historyPage(f){
  return title('Since 2015','Season history','Final standings and Finals MVPs. Expand any season to see the full table.')+formatTabs('history',f)+
    completed.filter(s=>inFormat(s,f)).map((s,i)=>{
      const list=[...s.results].sort((a,b)=>a.place-b.place), champ=list[0];
      return `<details class="box season" ${i===0?'open':''}><summary>${season(s)}${s.year===2021?'*':''}<span>🏆 ${name(champ.teamId)}</span></summary>
      ${champ.finalsMVP?`<p class="strip">Finals MVP &nbsp; <b>${esc(champ.finalsMVP)}</b></p>`:''}
      ${table(['Place','Owner','W–L','Reg. rank','Points'],list.map(r=>tr(r.place,owner(r.teamId,s.league)+`<small>${esc(r.teamName)}</small>`,`${r.wins}–${r.losses}`,r.regularSeasonRank,r.points?fixed(r.points):'—')))}</details>`;
    }).join('')+'<p class="fine">* The 2021 seasons retain the asterisk from the original league records.</p>';
}

function tradeCards(list){
  const assets=arr=>arr.map(v=>`<li>${Array.isArray(v)?`${v[0]} round ${v[1]} <span>(${name(v[2])})</span>`:esc(v)}</li>`).join('');
  return list.length?list.map(t=>`<article class="box trade">${kicker(labels[t.league]+' &nbsp; / &nbsp; '+day(t.date))}
    <div class="split">${Object.entries(t.got).map(([id,v])=>`<div>${owner(id,t.league)} received<ul>${assets(v)}</ul></div>`).join('')}</div></article>`).join(''):empty('No matching trades in the archive.');
}
function compare(a,b,f){
  const list=pair(a,b,f), tx=deals.filter(t=>inFormat(t,f)&&t.got[a]&&t.got[b]);
  const w=list.filter(g=>g.x>g.y).length,l=list.filter(g=>g.x<g.y).length,n=list.length;
  const margin=g=>Math.abs(g.x-g.y);
  const close=list.slice().sort((a,b)=>margin(a)-margin(b))[0];
  const box=title('Head to head','Rivalries',coverage(f)+' · Regular season')+formatTabs(`compare/${a}/${b}`,f)+
    `<section class="score"><div class="sides">
    ${choose('First owner','first',ownerChoices().filter(v=>v[0]!==b),a)}
    <a class="swap" aria-label="Swap owners" href="#compare/${b}/${a}/${f}">⇄</a>
    ${choose('Second owner','second',ownerChoices().filter(v=>v[0]!==a),b)}</div>
    <div class="sides big"><b>${n?w:'–'}</b><i>VS</i><b>${n?l:'–'}</b></div>
    <p>${n?`${w===l?'Series tied':name(w>l?a:b)+' leads'} · ${n} game${n===1?'':'s'}${n-w-l?' · '+(n-w-l)+' tied':''}`:'No shared games in this format'}</p></section>`;
  return box+metrics(stat('PPG',n?fixed(sum(list,g=>g.x)/n):'—',name(a)),stat('PPG',n?fixed(sum(list,g=>g.y)/n):'—',name(b)),
    stat('Closest finish',n?fixed(margin(close)):'—',n?`${season(close)} · W${close.week}`:''),
    stat('Trades together',tx.length))+
    review(list)+section('Game log')+(n?`<section class="box">${table(['Season',name(a),name(b),'Margin'],list.map(g=>tr(`${season(g)} · W${g.week}`,
      g.x>g.y?`<b>${fixed(g.x)}</b>`:fixed(g.x),g.y>g.x?`<b>${fixed(g.y)}</b>`:fixed(g.y),fixed(margin(g)))))}</section>`:empty('Try another pairing or league.'))+
    section('Trades together')+tradeCards(tx);
}

function recordPage(f){
  const list=games.filter(g=>inFormat(g,f));
  const cats=[['Closest wins',g=>-Math.abs(g.x-g.y)],['Biggest blowouts',g=>Math.abs(g.x-g.y)],
    ['Highest team scores',g=>Math.max(g.x,g.y)],['Highest losing scores',g=>Math.min(g.x,g.y)],
    ['Most combined points',g=>g.x+g.y],['Fewest combined points',g=>-g.x-g.y]];
  return title('Regular season','Record book',coverage(f))+formatTabs('records',f)+review(list)+
    `<div class="split">${cats.map(([label,fn],i)=>{
      const rows=list.filter(g=>g.x!==g.y||[2,4,5].includes(i)).sort((a,b)=>fn(b)-fn(a)).slice(0,5);
      return `<article class="box board"><h2>${label}</h2>${rows.map(g=>{
        const [a,b]=g.x>=g.y?[g.a,g.b]:[g.b,g.a];
        return `<a href="#compare/${a}/${b}/${g.league}"><span>${name(a)} ${fixed(Math.max(g.x,g.y))} · ${name(b)} ${fixed(Math.min(g.x,g.y))}<small>${season(g)} · Week ${g.week}</small></span><b>${fixed(Math.abs(fn(g)))}</b></a>`;
      }).join('')}</article>`;
    }).join('')}</div>`;
}

// Expected wins are calculated within each league and week, never across formats.
function allPlay(s){
  const rows={};
  for(let w=1;w<=s.through;w++){
    const scores=s.games.filter(g=>g[0]===w).flatMap(([,a,b,x,y])=>[[a,x,y],[b,y,x]]);
    for(const [id,p,opp] of scores){
      const r=rows[id]??={id,w:0,l:0,t:0,expected:0,pf:0};
      r[p>opp?'w':p<opp?'l':'t']++;
      r.expected+=sum(scores,([other,q])=>id===other?0:p>q?1:p===q?.5:0)/(scores.length-1);
      r.pf+=p;
    }
  }
  return Object.values(rows).map(r=>({...r,luck:r.w+r.t/2-r.expected})).sort((a,b)=>b.luck-a.luck);
}
const yearOptions = f => [...new Set(snapshots.filter(s=>inFormat(s,f)).map(s=>s.year))].map(y=>[y,y]);
function analytics(f,y){
  const list=snapshots.filter(s=>inFormat(s,f)&&s.year===y);
  return title('Regular season','Schedule luck','How many wins did your schedule add or cost you?')+
    formatTabs('analytics',f)+choose('Season','year',yearOptions(f),y)+
    `<p class="strip">Expected wins add up the share of opponents you would have beaten each week. A tie counts as half a win. Positive luck means you won more games than expected.</p>`+
    review(list)+list.map(s=>section(season(s))+`<div class="box">${table(['Owner','Actual','Expected','Luck','PPG'],allPlay(s).map(r=>tr(owner(r.id,s.league),wl(r),fixed(r.expected),`<b class="${r.luck>0?'green':''}">${signed(r.luck)}</b>`,fixed(r.pf/s.through))))}</div>`).join('');
}
function archivePage(page,f,y,id){
  const draft=page==='draft';
  return title('League archive',draft?'Draft room':'Trade tracker',coverage(f))+
    formatTabs(page,f)+`<div class="filters">${choose('Season','year',[['all','All seasons'],...yearOptions(f)],y)}
    ${choose('Owner','filterOwner',ownerChoices(true),id)}${search(draft?'Player or position':'Player or pick')}</div>
    <p class="fine">${draft?'Picks show the selecting owner.':'Picks show their original owner in parentheses. Dates are in UTC.'}</p>
    <div id="results"></div>`;
}
function filterArchive(page,f){
  const y=$('year').value,id=$('filterOwner').value,q=$('search').value.trim().toLowerCase();
  const match=s=>inFormat(s,f)&&(y==='all'||s.year===Number(y));
  if(page==='draft'){
    const list=snapshots.filter(match).flatMap(s=>s.draft.filter(([, ,a,p,pos])=>
      (id==='all'||a===id)&&`${p} ${pos}`.toLowerCase().includes(q)).map(([pick,round,a,p,pos])=>
        tr(`${season(s)}<small>Round ${round} · #${pick}</small>`,esc(p),esc(pos),owner(a,s.league))));
    $('results').innerHTML=section(list.length+' picks')+(list.length?`<div class="box">${table(['Draft','Player','Pos','Owner'],list)}</div>`:empty('No matching picks.'));
  }else{
    const list=deals.filter(t=>match(t)&&(id==='all'||t.got[id])&&Object.values(t.got).flat().some(asset=>
      (Array.isArray(asset)?`${asset[0]} round ${asset[1]} ${name(asset[2])}`:asset).toLowerCase().includes(q)));
    $('results').innerHTML=section(list.length+' trades')+tradeCards(list);
  }
}

function about(){
  return title('Jet Lag','Data notes')+`<article class="box notes">
    <h2>What’s included</h2><p>${leagueNames.dynasty} is our Dynasty league. ${leagueNames.redraft} is our Redraft league. Standings cover the regular season through Week ${current.seasons[0].through}. No league data is requested from Sleeper while you browse.</p>
    <h2>Different start dates</h2><p>Final placements and owner profiles use the completed league archive from 2015 onward. Each league in a year counts as a separate season. Playoff appearances use the original top-six finish rule. Season totals exclude any year without final results.</p>
    <p>Weekly scores, draft picks and trades cover ${coverage('both')}. Weekly comparisons and records exclude playoff games. Archived imports were captured in December 2025. The current snapshot is dated ${day(current.asOf)}.</p>
    <h2>2024 Redraft review</h2><p>David, Noah and Jeremy finished 8–6, 4–10 and 3–11 in the standings. The saved weekly scores give 6–8, 5–9 and 4–10. We’ve kept the official standings for career records and the original scores for game logs. Those weeks still need a commissioner check.</p>
    <p>Some historical season point totals also differ from the sum of archived weekly scores. Each view shows its own source.</p></article>`;
}
function menu(open){
  $('menu').setAttribute('aria-expanded', String(open));
  $('nav').classList.toggle('open',open);
}
const valid = id=>active.some(t=>t.id===id);
function route(){
  const [raw,x,y,z]=location.hash.slice(1).split('/');
  const page=Object.hasOwn(pages,raw)||['team','about'].includes(raw)?raw:'home';
  const val=page==='team'?y:page==='compare'?z:x;
  const f=formats.includes(val)?val:'both';
  const a=valid(x)?x:'bennyg',b=valid(y)&&y!==a?y:a==='noah'?'bennyg':'noah';
  const selYear=yearOptions(f).some(([v])=>v===Number(y))?Number(y):page==='analytics'?year:'all';
  const content={
    home,owners:()=>ownerList(f),team:()=>Object.hasOwn(owners,x)?teamPage(x,f):ownerList(f),
    compare:()=>compare(a,b,f),history:()=>historyPage(f),records:()=>recordPage(f),
    analytics:()=>analytics(f,selYear),trades:()=>archivePage(page,f,selYear,valid(z)?z:'all'),
    draft:()=>archivePage(page,f,selYear,valid(z)?z:'all'),about
  };
  menu(false);
  $('nav').innerHTML=Object.entries(pages).map(([k,v])=>`<a href="#${k}"${k===(page==='team'?'owners':page)?' aria-current="page"':''}>${v}</a>`).join('');
  $('content').innerHTML=content[page]();
  document.title=(page==='team'?(owners[x]?.owner||'Owners'):pages[page]||'Data notes')+' · THIS LEAGUE.';
  if(page==='compare'){
    const run=()=>{location.hash=`compare/${$('first').value}/${$('second').value}/${f}`;};
    $('first').onchange=$('second').onchange=run;
  }
  if(page==='analytics')$('year').onchange=()=>{location.hash=`analytics/${f}/${$('year').value}`;};
  if(['draft','trades'].includes(page)){
    const filter=()=>filterArchive(page,f);
    $('year').onchange=$('filterOwner').onchange=$('search').oninput=filter;
    filter();
  }
  $('content').focus({preventScroll:true});
  window.scrollTo(0,0);
}
async function boot(){
  const bundle=$('snapshot');
  const data=bundle?JSON.parse(bundle.textContent):Object.fromEntries(await Promise.all(
    ['teams','leagueHistory','archive','current'].map(async k=>{
      const res=await fetch(`./data/${k}.json`);
      if(!res.ok)throw Error(k);
      return [k,await res.json()];
    })));
  initialize(data);
  $('freshness').textContent='Snapshot · '+day(current.asOf);
  $('menu').onclick=()=>menu($('menu').getAttribute('aria-expanded')!=='true');
  $('nav').onclick=()=>menu(false);
  window.addEventListener('hashchange',route);
  route();
}
boot().catch(error=>{
  console.error(error);
  $('content').innerHTML=empty('The league archive could not load. Please refresh or reopen the complete preview.');
});
