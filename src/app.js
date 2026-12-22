'use strict';

const formats = ['dynasty', 'redraft'];
const labels = {both:'Both', dynasty:'Dynasty', redraft:'Redraft'};
const leagueNames = {dynasty:'Rome Odunze Breakout Year?', redraft:'Jet lag so no'};
const pages = {standings:'Standings',scores:'Scores',insider:'Jet Lag Insider',match:'Matchup Center',double:'Doubleheader',charts:'Chart room',rewind:'Playoff rewind',offseason:'Team building',legends:'Legends',wrapped:'Jet Lag Wrapped',home:'Home', playoffs:'Playoffs', recaps:'Weekly', cross:'My week', box:'Box scores', players:'Players', office:'Roster moves', race:'Playoff odds', club:'Clubhouse', museum:'Museum', preview:'Game previews', owners:'Owners', compare:'Compare', analytics:'Analytics', trades:'Trades', verdicts:'Trade records', draft:'Drafts', records:'Records', hall:'Hall of Fame & Shame', history:'History', network:'Trade network', lineups:'Lineup efficiency', about:'Data notes'};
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
const section = (title,link='',text='View all') => `<div class="line"><h2>${title}</h2>${link?`<a href="#${link}">${text}</a>`:''}</div>`;
const title = (over,main,sub='') => `<div class="title">${kicker(over)}<h1>${main}</h1>${sub?`<p>${sub}</p>`:''}</div>`;
const stat = (label,val,sub='') => `<div><small>${label}</small><strong>${val}</strong>${sub?`<span>${sub}</span>`:''}</div>`;
const metrics = (...items) => `<div class="metrics box">${items.join('')}</div>`;
const table = (headers, rows) => `<div class="table"><table><thead><tr>${headers.map(t=>`<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const tr = (...cells) => `<tr>${cells.map(c=>`<td>${c}</td>`).join('')}</tr>`;
const tabs = (key,choices,url) => `<div class="tabs">${choices.map(c=>`<a href="#${url(c)}"${key===c?' aria-current="true"':''}>${esc(labels[c]||c)}</a>`).join('')}</div>`;
const formatTabs = (path,f,suffix='') => tabs(f,['both',...formats],v=>`${path}/${v}${suffix}`);
const choose = (label,attr,options,val) => `<label>${label}<select id="${attr}">${options.map(([k,v])=>`<option value="${esc(k)}"${String(k)===String(val)?' selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
const ownerChoices = (all=false) => [...(all?[['all','All owners']]:[]),...active.map(t=>[t.id,t.owner])];

let postseason, lineups, teams, active, owners, completed, snapshots, current, year, games, deals;
let boxes,office,community,editions,market;
function boxSeason(l,y){return boxes?.seasons?.find(s=>s.league===l&&s.year===Number(y));}
function weekBox(l,y,w,id){return boxSeason(l,y)?.weeks?.[Number(w)-1]?.[id]||[];}
function playerName(p){return boxes?.players?.[p]?.[0] || (String(p)==='0'?'Vacant':String(p));}
function initialize(data) {
  boxes=data.boxes||{players:{},seasons:[]};
  office=data.office||{seasons:[]};
  market=data.market||null;
  community=data.community||{};
  editions=data.editions||[];
  postseason=data.postseason||{seasons:[]};
  lineups=data.lineups||{seasons:[]};
  teams=data.teams;
  owners=Object.fromEntries(teams.map(t=>[t.id,t]));
  active=teams.filter(t=>t.redraftActive||t.dynastyActive).sort((a,b)=>a.owner.localeCompare(b.owner));
  completed=data.leagueHistory.filter(s=>s.results.length).sort((a,b)=>b.year-a.year||a.league.localeCompare(b.league));
  current=data.current;
  year=current.seasons[0].year;
  snapshots=[...current.seasons,...data.archive.map(officialScores)].sort((a,b)=>b.year-a.year||a.league.localeCompare(b.league));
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
function pair(a,b,f,scope='regular'){
  const postseasonRows=scope==='regular'?[]:playoffGames().map(g=>({...g,playoff:true}));
  const rows=scope==='regular'?games:scope==='playoffs'?postseasonRows:[...games,...postseasonRows];
  return rows.filter(g=>inFormat(g,f)&&((g.a===a&&g.b===b)||(g.b===a&&g.a===b)))
    .map(g=>g.a===a?g:{...g,a,b,x:g.y,y:g.x}).sort((p,q)=>q.year-p.year||q.week-p.week);
}
function officialScores(s){
  if(!s.adjustments?.length)return s;
  // The archive retains the original lineup points. Apply verified custom_points once.
  const adjusted=s.games.map(game=>game.slice());
  for(const [w,id,raw,official] of s.adjustments){
    const g=adjusted.find(([v,a,b])=>w===v&&(a===id||b===id));
    if(!g||g[g[1]===id?3:4]!==raw)throw Error('Score correction mismatch');
    g[g[1]===id?3:4]=official;
  }
  return {...s,games:adjusted};
}
const review = list => list.some(s=>s.year===2024&&s.league==='redraft')
  ? '<p class="notice">2024 Redraft includes six commissioner score adjustments. <a href="#about">See original scores</a></p>':'';
function coverage(f){
  return formats.filter(l=>f==='both'||l===f).map(l=>{
    const ys=snapshots.filter(s=>s.league===l).map(s=>s.year);
    return `${labels[l]} ${Math.min(...ys)}–${Math.max(...ys)}`;
  }).join(' &nbsp; · &nbsp; ');
}
// An original night game illustration. All geometry is inline for the offline edition.
function stadium(){
  const series=(length,draw)=>Array.from({length},(_,i)=>draw(i)).join('');
  const mast=(x,y,tilt)=>`<g transform="translate(${x} ${y})">
    <path d="M-5 5L-8 175H7L5 5" fill="#08162d"/><path d="M-5 4L-8 160" stroke="#fac975" stroke-width="2"/>
    <g transform="rotate(${tilt})"><rect x="-48" y="-21" width="96" height="42" rx="3" fill="#152339" stroke="#a5d5ff"/>
    <rect x="-45" y="-18" width="90" height="36" fill="url(#bulbs)"/>
    <ellipse rx="108" ry="84" fill="url(#glow)"/></g></g>`;
  return `<svg class="stadium" viewBox="0 0 820 340" fill="none" aria-hidden="true" preserveAspectRatio="xMaxYMid slice">
    <defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="#0c2648"/><stop offset=".38" stop-color="#305886"/><stop offset=".67" stop-color="#ee9c59"/><stop offset="1" stop-color="#ffe297"/>
      </linearGradient>
      <linearGradient id="fade"><stop stop-color="#091d38"/><stop offset=".38" stop-color="#091d38" stop-opacity="0"/></linearGradient>
      <radialGradient id="glow"><stop stop-color="white" stop-opacity=".86"/><stop offset=".5" stop-color="#bfdfff" stop-opacity=".27"/><stop offset="1" stop-color="#96c7ff" stop-opacity="0"/></radialGradient>
      <pattern id="bulbs" width="9" height="9" patternUnits="userSpaceOnUse"><rect x="1" y="1" width="7" height="7" rx="2" fill="#fff9cc"/></pattern>
      <pattern id="fans" width="51" height="10" patternUnits="userSpaceOnUse"><path d="M0 3h2m9 0h1m11 0h2m8 0h3M8 8h3m4 0h1m5 0h4m16 0h2" stroke="#9dbdd9" stroke-width="2"/><path d="M6 3h2m31 0h2M0 8h3m28 0h3m14-5h2" stroke="#ffcc64" stroke-width="2"/></pattern>
      <linearGradient id="turf" x2="0" y2="1"><stop stop-color="#3c947e"/><stop offset="1" stop-color="#103c4c"/></linearGradient>
      <radialGradient id="hide" cx=".48" cy=".12" r=".91"><stop stop-color="#ffad5d"/><stop offset=".28" stop-color="#de692d"/><stop offset=".63" stop-color="#8c341e"/><stop offset=".86" stop-color="#521e1b"/><stop offset="1" stop-color="#280f17"/></radialGradient>
      <linearGradient id="tape" x2="0" y2="1"><stop stop-color="#fffae4"/><stop offset=".48" stop-color="#ffefcd"/><stop offset=".8" stop-color="#c28d6c"/><stop offset="1" stop-color="#875848"/></linearGradient>
      <pattern id="grain" width="6" height="5" patternUnits="userSpaceOnUse"><path d="M1 1h1M4 3.5h1" stroke="#3c1014" stroke-width="1.65" stroke-linecap="round"/><path d="M1 0h1m2 2.5h1" stroke="#ffdb8c" stroke-width=".75"/></pattern>
      <path id="skin" d="M-161 0Q-161-12-129-36C-42-102 74-95 151-16Q169 1 150 18C69 98-56 102-144 23Q-161 7-161 0Z"/>
      <clipPath id="edge"><use href="#skin"/></clipPath>
    </defs>
    <path fill="url(#sky)" d="M0 0h820v340H0z"/>
    <g fill="#bad5ea" opacity=".62">${series(47,i=>`<circle cx="${(i*143)%816}" cy="${(i*i*73)%148}" r="${i%5===1?1.3:.65}"/>`)}</g>
    <g fill="#ffce89" opacity=".45"><path d="M0 152l282 14 92 11H0zm820-57-80 16-62 24 142-13zM820 142l-144 26 144-9z"/></g>
    <g fill="#152d4a">${series(38,i=>`<rect x="${i*23}" y="${171+(i*37%41)}" width="24" height="82"/>`)}</g>
    ${mast(289,103,-12)}${mast(753,59,12)}
    <path d="M237 132L28 290h434l-115-172zm475-46L498 295h322V91Z" fill="#d3eaff" opacity=".085"/>
    <g fill="#071d38"><path id="stands" d="M0 110Q400 314 820 129V292H0Z"/>
    </g><use href="#stands" fill="url(#fans)" opacity=".38"/>
    <path d="M0 108Q400 312 820 127M0 164Q400 330 820 181M0 235Q400 307 820 230" stroke="#071d38" stroke-width="12"/>
    <path d="M0 106Q400 310 820 125M0 164Q400 330 820 181" stroke="#ffcd57" stroke-width="3"/>
    <path d="M0 242Q400 316 820 238" stroke="#b1d4ed" stroke-width="3"/>
    <path d="M0 262Q410 286 820 262v85H0" fill="url(#turf)"/>
    <path d="M0 282H820M0 296H820M0 320H820" stroke="#d9f6df" opacity=".55" stroke-width="2"/>
    <path d="M0 290H820M0 308H820M0 337H820" stroke="#082e44" stroke-width="6" opacity=".25"/>
    <path d="${series(16,i=>`M${280+i*28} 274l${(i-7)*68} 83`)}" stroke="white" stroke-width="1.7" opacity=".39"/>
    <ellipse cx="542" cy="315" rx="158" ry="10" fill="#021830" opacity=".48"/>
    <g transform="translate(535 163) rotate(-24)">
      <g fill="#ffca42"><path d="M-381-42H0v12h-318zm58 48H0v16h-258zm76 50H0v8h-211Z"/><path d="M-488-17H-93v4h-357z" opacity=".7"/></g>
      <path d="M-301-59h206m-171 98h152m-96 38h98" stroke="#fff5bd" stroke-width="3"/>
      <use href="#skin" fill="url(#hide)" stroke="#0a192e" stroke-width="10"/>
      <g clip-path="url(#edge)">
        <use href="#skin" fill="url(#grain)" opacity=".54"/>
        <path d="M-93-71Q-164-18-101 73M94-72Q164-16 100 73" stroke="url(#tape)" stroke-width="22"/>
        <path d="M-162 1Q-14-64 161 0M-163 1Q-23 116 163 0" stroke="#39151b" stroke-width="4" opacity=".74"/>
        <path d="M-162 4Q-14-60 161 3" stroke="#ffbd6e" opacity=".75" stroke-width="2"/>
        <path d="M-65-30Q-5-41 63-30" stroke="#2d1620" stroke-width="16" stroke-linecap="round"/>
        <path d="M-65-32Q-5-43 63-32" stroke="#efd7bc" stroke-width="7" stroke-linecap="round"/>
        ${series(8,i=>`<g transform="translate(${i*16-57} ${-37+(i-3.5)**2*.35}) rotate(${(i-3.5)*3})"><rect x="-5" y="-12" width="12" height="28" rx="6" fill="#4e201b"/><rect x="-5" y="-13" width="9" height="25" rx="4" fill="#fff4d8"/></g>`)}
        <path d="M-140-28Q-18-111 106-52" stroke="#ffdaa2" stroke-width="6" opacity=".7"/>
      </g>
      <use href="#skin" stroke="#ffc556" stroke-width="2"/>
    </g>
    <path fill="url(#fade)" d="M0 0h820v340H0z"/>
  </svg>`;
}

const icons={
  dynasty:'<path d="m3 6 5 5 4-7 4 7 5-5-2 12H5ZM6 21h12"/>',
  redraft:'<path d="M14 2 4 14h7l-1 8 10-12h-7Z"/>',
  compare:'<circle cx="8" cy="8" r="3"/><path d="M2 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M16 5a3 3 0 0 1 0 6m1 3a5 5 0 0 1 5 5v1"/>',
  medal:'<circle cx="12" cy="14" r="7"/><path d="M8 8 4 2h6l2 4 2-4h6l-4 6m-5 5 1-1v5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  flip:'<path d="M7 3v12l-4-4m4 4 4-4m6 10V9l4 4m-4-4-4 4"/>',
  trophy:'<path d="M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2c0 5 2 7 5 7m11-7h4c0 5-2 7-5 7m-5 3v6m-4 0h8"/>'
};
const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.9">${icons[k]}</svg>`;
const face=id=>`<span aria-hidden="true" class="avatar tone${teams.findIndex(t=>t.id===id)%7}">${esc(owners[id].owner.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase())}</span>`;
const badge=l=>`<span class="badge ${l}">${icon(l)}${labels[l]}</span>`;
function lastFive(s,id){
  return s.games.filter(g=>g[1]===id||g[2]===id).sort((a,b)=>a[0]-b[0]).slice(-5).map(([week,a,b,x,y])=>{
    const result=x===y?'T':(a===id?x>y:y>x)?'W':'L';
    return `<i class="form${result}" title="Week ${week} · ${name(a)} ${fixed(x)} vs ${name(b)} ${fixed(y)}">${result}</i>`;
  }).join('');
}
function standings(s,key='rank',direction=1){
  const cols=[['rank','#'],['id','Owner'],['w','W–L'],['pf','PF'],['pa','PA']];
  const list=[...s.standings].sort((a,b)=>{
    const order=key==='id'?name(a.id).localeCompare(name(b.id)):a[key]-b[key];
    return direction*order||a.rank-b.rank;
  });
  const col=([k,label])=>`<th scope="col" aria-sort="${key===k?(direction===1?'ascending':'descending'):'none'}"><button data-sort="${k}" data-league="${s.league}" data-next="${key===k?-direction:['pf','w','pa'].includes(k)?-1:1}">${label}<span aria-hidden="true"></span></button></th>`;
  const rows=list.map(t=>`<tr class="${t.rank===1?'leader':''}">
    <td>${t.rank}</td><td><a class="owner identity" href="#team/${t.id}/${s.league}">${face(t.id)}${name(t.id)}</a></td>
    <td><b>${wl(t)}</b></td><td>${fixed(t.pf)}<small class="mobileAgainst">PA ${fixed(t.pa)}</small></td><td>${fixed(t.pa)}</td><td><div class="form">${lastFive(s,t.id)}</div></td></tr>`);
  return `<div class="standhead">${badge(s.league)}<h3>${leagueNames[s.league]}</h3></div>
    <div class="table"><table aria-label="${labels[s.league]} standings">
    <thead><tr>${cols.map(col).join('')}<th scope="col">Last 5</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}
function weekly(s,week){
  const matches=s.games.filter(g=>g[0]===week);
  const team=(a,x,y)=>`<span class="${x>y?'winner':''}"><span>${name(a)}</span><b>${fixed(x)}</b></span>`;
  return `<section class="slate"><h3>${badge(s.league)}</h3><div>${matches.map(([,a,b,x,y])=>
    `<a href="#match/${s.league}/${s.year}/${week}/${a}" title="Compare ${name(a)} and ${name(b)}">${team(a,x,y)}${team(b,y,x)}</a>`).join('')}</div></section>`;
}
function home(f='both'){
  const leagues=formats.filter(l=>f==='both'||l===f).map(l=>leagueNames[l]);
  return `<div class="home-leagues">${formatTabs('home',f)}
    <span>${leagues.join(' · ')} &nbsp; / &nbsp; Updated ${day(current.asOf)}</span></div>
    <div id="ds-home">${deskHome(f)}</div>
    ${frontPage(f)}
    ${askSearch(f)}
    ${insiderStrip(f)}`;
}

function standingsPage(f){
  const show=current.seasons.filter(s=>inFormat(s,f));
  return title('Regular season',year+' standings','The top five by record qualify, plus the highest scorer among the remaining teams.')+
    formatTabs('standings',f)+`
    <div class="split ranks">${show.map(s=>`<section id="rank-${s.league}" class="box standings">${standings(s)}</section>`).join('')}</div>
    <p class="tableNote">PF = points for &nbsp; · &nbsp; PA = points against &nbsp; · &nbsp; Last five games run from oldest to newest.</p>`;
}

function scoresPage(f,y,w){
  const years=yearOptions(f);
  const selected=years.some(([v])=>v===Number(y))?Number(y):year;
  const show=snapshots.filter(s=>inFormat(s,f)&&s.year===selected);
  const last=Math.min(...show.map(s=>s.through));
  const n=Number.isInteger(+w)&&+w>0&&+w<=last?+w:last;
  const weeks=Array.from({length:last},(_,i)=>[last-i,'Week '+(last-i)]);
  return title('Regular season','Weekly scores')+`<div class="score-board">
    ${formatTabs('scores',f,'/'+selected+'/'+n)}
    ${choose('Season','scoreYear',years,selected)}${choose('Week','scoreWeek',weeks,n)}</div>
    <div class="jumpLinks"><a href="#recaps/${f}/${selected}/${n}">Week ${n} recap</a>
    <a href="#box/${f}/${selected}/${n}">Box scores →</a></div>
    <div id="slates">${show.map(s=>weekly(s,n)).join('')}</div>`;
}

function bindStandings(){
  $('content').onclick=e=>{
    const button=e.target.closest('button[data-sort]');
    if(!button)return;
    const {league,sort,next}=button.dataset;
    const slot=$('rank-'+league);
    slot.innerHTML=standings(current.seasons.find(s=>s.league===league),sort,Number(next));
    slot.querySelector(`[data-sort="${sort}"]`).focus({preventScroll:true});
  };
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
    `<div class="jumpLinks"><a href="#museum/${f}/ratings">GM ratings →</a><a href="#museum/${f}/room">Trophy room →</a></div>`+
    `<section class="box ownersTable">${table(['Owner','Titles','W–L','Win %','Seasons','Avg finish'],rows.map(t=>tr(owner(t.id,f),t.rings,wl(t),pct(t.w,t.w+t.l),t.n,fixed(t.avg))))}</section>`;
}
function historyPage(f,requested){
  const years=[...new Set(completed.filter(s=>inFormat(s,f)).map(s=>s.year))];
  const y=years.includes(+requested)?+requested:'all';
  return title('Since 2015','Final standings','Expand any season for the full table and Finals MVP.')+
    formatTabs('history',f,'/'+y)+choose('Season','historyYear',[['all','All seasons'],...years.map(v=>[v,v])],y)+
    completed.filter(s=>inFormat(s,f)&&(y==='all'||s.year===y)).map((s,i)=>{
      const list=[...s.results].sort((a,b)=>a.place-b.place), champ=list[0];
      return `<details class="box season" ${i===0?'open':''}><summary>${season(s)}${s.year===2021?'*':''}<span>${icon('trophy')} ${name(champ.teamId)}</span></summary>
      ${champ.finalsMVP?`<p class="strip">Finals MVP &nbsp; <b>${esc(champ.finalsMVP)}</b></p>`:''}
      <a class="history-link" href="#playoffs/${s.league}/${s.year}">View postseason →</a><a class="history-link" href="#museum/${s.league}/yearbook/${s.year}">Yearbook →</a>
      ${table(['Place','Owner','W–L','Reg. rank','Points'],list.map(r=>tr(r.place,owner(r.teamId,s.league)+`<small>${esc(r.teamName)}</small>`,`${r.wins}–${r.losses}`,r.regularSeasonRank,r.points?fixed(r.points):'—')))}</details>`;
    }).join('')+'<p class="fine">* The 2021 seasons retain the asterisk from the original league records.</p>';
}

function tradeCards(list){
  const assets=(arr,l)=>arr.map(v=>`<li>${assetLink(v,l)}</li>`).join('');
  return list.length?list.map(t=>`<article class="box trade"><div class="deal-title">${kicker(labels[t.league]+' &nbsp; / &nbsp; '+day(t.date))}<span><a class="ax-tree-link" href="#verdicts/${t.league}/all/all/${t.id}">${t.league==='dynasty'?'Then vs. now':'Trade grade'} ›</a> &nbsp; ${tradeTreeLink(t)}</span></div>
    <div class="split">${Object.entries(t.got).map(([id,v])=>`<div>${owner(id,t.league)} received<ul>${assets(v,t.league)}</ul></div>`).join('')}</div></article>`).join(''):empty('No matching trades in the archive.');
}
function compare(a,b,f,scope='regular'){
  const path='compare/'+a+'/'+b;
  const scopes={regular:'Regular season',playoffs:'Playoffs',all:'Combined'};
  const list=pair(a,b,f,scope), tx=deals.filter(t=>inFormat(t,f)&&t.got[a]&&t.got[b]);
  const w=list.filter(g=>g.winner?g.winner===a:g.x>g.y).length,l=list.filter(g=>g.winner?g.winner===b:g.x<g.y).length,n=list.length;
  const margin=g=>Math.abs(g.x-g.y);
  const close=list.slice().sort((a,b)=>margin(a)-margin(b))[0];
  const box=title('Head to head','Rivalries',coverage(f))+
    '<div class="scope">'+formatTabs(path,f,'/'+scope)+
    '<div class="tabs">'+Object.entries(scopes).map(([k,v])=>`<a href="#${path}/${f}/${k}"${k===scope?' aria-current="true"':''}>${v}</a>`).join('')+'</div></div>'+
    (scope==='regular'?'':'<p class="fine scope-note">Playoffs include completed championship-bracket games and placement games. Consolation rounds are excluded.</p>')+
    `<section class="score"><div class="sides">
    ${choose('First owner','first',ownerChoices().filter(v=>v[0]!==b),a)}
    <a class="swap" aria-label="Swap owners" href="#compare/${b}/${a}/${f}/${scope}">${icon('flip')}</a>
    ${choose('Second owner','second',ownerChoices().filter(v=>v[0]!==a),b)}</div>
    <div class="sides big"><b>${n?w:'–'}</b><i>VS</i><b>${n?l:'–'}</b></div>
    <div class="series" aria-hidden="true">${list.slice().reverse().map(g=>`<i class="${g.x===g.y?'tie':g.x>g.y?'sideA':'sideB'}" title="${season(g)} W${g.week} · ${fixed(g.x)} – ${fixed(g.y)}"></i>`).join('')}</div>
    <p>${n?`${w===l?'Series tied':name(w>l?a:b)+' leads'} · ${n} game${n===1?'':'s'}${n-w-l?' · '+(n-w-l)+' tied':''}`:'No shared games in this format'}</p></section>`;
  return box+`<div class="jumpLinks"><a href="#museum/${f}/posters/${a}/${b}">Rivalry poster →</a><a href="#analytics/${f}/swap/${year}/${a}~${b}">Swap schedules →</a></div>`+metrics(stat('PPG',n?fixed(sum(list,g=>g.x)/n):'—',name(a)),stat('PPG',n?fixed(sum(list,g=>g.y)/n):'—',name(b)),
    stat('Closest finish',n?fixed(margin(close)):'—',n?`${season(close)} · W${close.week}`:''),
    stat('Trades together',tx.length))+
    deskCompare(a,b,f)+review(list)+section('Game log')+(n?`<section class="box seriesTable">${table(['Season',name(a),name(b),'Margin'],list.map(g=>tr(`<a href="#${g.playoff?'playoffs':'recaps'}/${g.league}/${g.year}/${g.playoff?'championship':g.week}">${season(g)} · ${g.playoff?'Playoffs · ':''}W${g.week}</a> · <a href="#match/${g.league}/${g.year}/${g.week}/${a}">Matchup</a> · <a href="#box/${g.league}/${g.year}/${g.week}/${a}">Box</a>`,
      g.x>g.y?`<b>${fixed(g.x)}</b>`:fixed(g.x),g.y>g.x?`<b>${fixed(g.y)}</b>`:fixed(g.y),fixed(margin(g)))))}</section>`:empty('Try another pairing or league.'))+
    section('Trades together')+tradeCards(tx);
}

function recordPage(f){
  const list=games.filter(g=>inFormat(g,f));
  const cats=[['Closest wins',g=>-Math.abs(g.x-g.y)],['Biggest blowouts',g=>Math.abs(g.x-g.y)],
    ['Highest team scores',g=>Math.max(g.x,g.y)],['Highest losing scores',g=>Math.min(g.x,g.y)],
    ['Most combined points',g=>g.x+g.y],['Fewest combined points',g=>-g.x-g.y]];
  return title('Regular season','Record book',coverage(f))+formatTabs('records',f)+`<div class="jumpLinks"><a href="#legends/${f}/records">Within reach</a><a href="#hall/${f}">Hall of Fame &amp; Shame</a><a href="#playoffs/${f}">Playoff records</a></div>`+review(list)+
    `<div class="split">${cats.map(([label,fn],i)=>{
      const rows=list.filter(g=>g.x!==g.y||[2,4,5].includes(i)).sort((a,b)=>fn(b)-fn(a)).slice(0,5);
      return `<article class="box board"><h2>${label}</h2>${rows.map(g=>{
        const [a,b]=g.x>=g.y?[g.a,g.b]:[g.b,g.a];
        return `<a href="#box/${g.league}/${g.year}/${g.week}/${a}"><span>${name(a)} ${fixed(Math.max(g.x,g.y))} · ${name(b)} ${fixed(Math.min(g.x,g.y))}<small>${season(g)} · Week ${g.week}</small></span><b>${fixed(Math.abs(fn(g)))}</b></a>`;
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
// Only direct championship entrants count, including the two semifinal byes.
// A reassigned points berth can put a team outside the top six into this field.
function dynastyDraftOrder(s,scenario){
  const same=v=>v.league==='dynasty'&&v.year===s.year;
  const season=current.seasons.find(same);
  const bracket=postseason?.seasons?.find(same);
  const games=(bracket?.winners||[]).filter(g=>!(g.place>1));
  const entrants=games.flatMap(g=>[!g.fromA&&g.a,!g.fromB&&g.b]).filter(Boolean);
  const field=new Set(entrants);
  const ids=Object.keys(s.rosters).sort((a,b)=>name(a).localeCompare(name(b)));
  const confirmed=season?.through===14&&ids.length===12&&entrants.length===6&&field.size===6&&
    entrants.every(id=>ids.includes(id));
  const rows=ids.map(id=>{
    const value=season?.standings.find(t=>t.id===id)?.maxPF;
    return {id,maxPF:Number.isFinite(value)?value:null,playoff:confirmed?field.has(id):null,slot:null};
  });
  if(!confirmed)return {rows,note:'Draft slots are pending the final regular-season totals and confirmed playoff field.'};
  const warnings=new Set();
  function byMaxPF(group,first){
    // Alphabetical placeholders are for the mock only. A tie never gets a number.
    const byName=(a,b)=>name(a.id).localeCompare(name(b.id));
    if(group.some(r=>r.maxPF===null)){
      group.sort(byName);
      warnings.add('Missing Max PF keeps the affected group open.');
      return;
    }
    group.sort((a,b)=>a.maxPF-b.maxPF||byName(a,b));
    group.forEach((row,i)=>{
      if(row.maxPF===group[i-1]?.maxPF||row.maxPF===group[i+1]?.maxPF){
        warnings.add('Tied teams await a tiebreaker.');
      }else row.slot=first+i;
    });
  }
  const early=rows.filter(r=>!r.playoff),late=rows.filter(r=>r.playoff);
  byMaxPF(early,1);
  // Only the bracket preview and mock can supply a local scenario. Never read
  // placement games or use projected scores to decide a saved pick.
  const path=scenario?scenario.filter(g=>!(g.place>1)):games;
  const remaining=new Map(late.map(r=>[r.id,r]));
  const groups=[];
  for(const round of [1,2,3]){
    const matches=path.filter(g=>g.round===round);
    const exits=[];
    for(const g of matches){
      const winner=scenario?g.decided:g.winner;
      if(!g.a||!g.b||g.a===g.b||!remaining.has(g.a)||!remaining.has(g.b)||![g.a,g.b].includes(winner))continue;
      const loser=remaining.get(winner===g.a?g.b:g.a);
      loser.status=round===1?'Round 1 exit':round===2?'Semifinal exit':'Runner-up';
      exits.push(loser);
      if(round===3){
        const champ=remaining.get(winner);
        champ.status='Champion';
        exits.push(champ);
      }
    }
    if(matches.length!==(round===3?1:2)||new Set(exits).size!==2)break;
    if(round===3){
      exits[0].slot=11;
      exits[1].slot=12;
    }else byMaxPF(exits,round===1?7:9);
    for(const r of exits)remaining.delete(r.id);
    groups.push(exits);
  }
  const pending=[...remaining.values()];
  for(const r of pending){
    const last=path.filter(g=>g.a===r.id||g.b===r.id).at(-1);
    r.round=last?.round;
    r.status??=r.round===3?'Finalist':r.round===2?'Semifinals':'Round 1';
  }
  pending.sort((a,b)=>a.round-b.round);
  const note=['Playoff order is provisional. Lower regular-season Max PF picks first within each elimination round.',...warnings].join(' ');
  return {rows:[...early,...groups.flat(),...pending],groups,note};
}
const rookiePick=(round,slot)=>slot?round+'.'+String(slot).padStart(2,'0'):'TBD';

// The pick belongs to its original seat unless a live transfer says otherwise.
function offseasonCapital(s){
  const years=[...new Set([s.year+1,...s.picks.map(v=>v[0])])].sort((a,b)=>a-b);
  const rounds=Array.from({length:s.rounds},(_,i)=>i+1);
  const seats=Object.keys(s.rosters).sort((a,b)=>name(a).localeCompare(name(b)));
  const picks=years.flatMap(y=>rounds.flatMap(r=>seats.map(origin=>{
    const current=s.picks.find(([v,n,k])=>v===y&&n===r&&k===origin);
    return {y,r,origin,id:current?.[3]||origin};
  })));
  return {years,rounds,picks};
}
function firstRoundSummary({years,picks},id){
  const firsts=picks.filter(p=>p.r===1&&p.id===id);
  return [...years.map(y=>firsts.filter(p=>p.y===y).length+' in '+y),firsts.length+' total'].join(' · ');
}

const yearOptions = f => [...new Set(snapshots.filter(s=>inFormat(s,f)).map(s=>s.year))].map(y=>[y,y]);
function about(){
  return title('Jet Lag','Data notes')+`<article class="box notes">
    <h2>What’s included</h2><p>${leagueNames.dynasty} is our Dynasty league. ${leagueNames.redraft} is our Redraft league. Standings cover the regular season through Week ${current.seasons[0].through}. No league data is requested from Sleeper while you browse.</p>
    <h2>Jet Lag Weekly</h2><p>Issues come from saved scores, lineups, moves and brackets. Earlier previews use only past results. Replay panels hold everyone else’s points fixed. Bench comparisons are hindsight, with no claim about injuries or start times. Game previews use each league’s own scoring.</p>
    <p>Pick ’em grades only saved predictions. A pick, vote or simulation on your device doesn’t send anything to the league. Share entries in the group chat for review. Quotes appear only when supplied.</p>
    <p>Five playoff spots go by record. The highest-scoring owner among the rest gets the sixth. Playoff odds simulate possible results, with assumed tiebreakers. The official bracket settles each field.</p>
    <p>Dynasty rookie picks 1–6 go to teams that missed the playoffs, from lowest to highest regular-season Max PF on Sleeper. Traded picks keep the original team’s slot in each round.</p>
    <p>Playoff order is provisional. First-round exits get 7–8 and semifinal exits get 9–10. We project lower Max PF first within each pair, pending league confirmation. The runner-up gets 11 and the champion gets 12. Third- and fifth-place games have no effect. Future picks use saved results only. Trying winners in Playoffs changes only your bracket preview.</p>
    <p>A missing waiver bid stays unknown. The move log uses Denver time. The Deals page shows the completion date in UTC.</p>
    <h2>Team settings and charts</h2><p>Choose your team on Home to save it in this browser. Change team lets you switch or reset. Shared links with a specific owner take priority. Doubleheader replays earlier weekly scores against two confirmed opponents. It compares points and leaves both brackets unchanged.</p>
    <p>Matchup Center shows what was known before a game. Open its result to see how it ended. In Compare, career rankings use completed seasons while the weekly chart uses the season you choose. Wrapped updates through the last saved week. Downloading a card saves it on your device.</p>
    <h2>Different start dates</h2><p>Final placements and owner profiles use the completed league archive from 2015 onward. Each league in a year counts as a separate season. Career playoff appearances count top-six finishes in the archived final table. Season totals exclude any year without final results.</p>
    <p>Weekly scores, draft picks and trades cover ${coverage('both')}. Rivalries default to regular season. Switch to Playoffs or Combined to include completed title-bracket games. The record book is regular season only.</p>
    <h2>Official scores and seedings</h2>
    <p>Sleeper’s published bracket takes precedence over rank. A commissioner can change which team advances. Games without a confirmed winner remain open. Picks in the bracket simulator stay on your screen.</p>
    <p>Game results use official scores. Lineup efficiency uses points earned by starters. The six 2024 Redraft adjustments below reconcile David’s 8–6, Noah’s 4–10 and Jeremy’s 3–11 records. David’s results changed in Weeks 3 and 11.</p>
    ${table(['Week','Owner','Original','Official'],snapshots.flatMap(s=>s.adjustments||[]).map(([w,id,x,y])=>tr(w,owner(id,'redraft'),fixed(x),fixed(y))))}
    <p>Noah’s 2023 Redraft total in Sleeper and the season archive is one point below the sum of his weekly scores. No custom score was supplied, so both sources are shown as recorded. Joemass’s 2025 Redraft total was corrected to 1,476.42, matching both Sleeper and the weekly sum.</p></article>`;
}
function menu(open){
  $('menu').setAttribute('aria-expanded', String(open));
  $('nav').classList.toggle('open',open);
}
const valid = id=>active.some(t=>t.id===id);
function route(){
  const [raw,x,y,z,q,gradeScope,pickNo]=location.hash.slice(1).split('/');
  const oldScores=raw==='home'&&/^\d{1,2}$/.test(y);
  const page=oldScores?'scores':Object.hasOwn(pages,raw)||['team','assets'].includes(raw)?raw:'home';
  const val=page==='team'?y:page==='compare'?z||x:x;
  const f=formats.includes(val)?val:'both';
  const a=valid(x)?x:'bennyg',b=valid(y)&&y!==a?y:a==='noah'?'bennyg':'noah';
  const selYear=yearOptions(page==='verdicts'?'both':f).some(([v])=>v===Number(y))?Number(y):'all';
  const scope=['playoffs','all'].includes(q)?q:'regular';
  const preferred=deskFavorite()||undefined;
  const chosen=q||preferred;
  const archive=['draft','trades'].includes(page)?archiveState(page,f,y,z,q,gradeScope):null;
  const content={
    match:()=>matchView(f,y,z,chosen),
    double:()=>doubleView(f,y,z,chosen),
    charts:()=>chartsView(f,y,z,chosen),
    rewind:()=>rewindView(f,y,z,chosen),
    offseason:()=>offseasonView(f,y,z,chosen,gradeScope),
    legends:()=>legendsView(f,y,z,y&&y!=='lineup'?q:chosen),
    wrapped:()=>wrappedView(f,y,z||preferred,q),
    box:()=>boxView(f,y,z,q),
    players:()=>playersView(f,y,z,q),
    office:()=>officeView(f,y,z,q),
    insider:()=>insiderView(f,y,z,q),
    verdicts:()=>verdictView(f,selYear,z,q,gradeScope,pickNo),
    cross:()=>crossView(f,y,z,chosen),
    race:()=>raceView(f,y,z,chosen),
    club:()=>clubView(f,y,z,q),
    museum:()=>museumView(f,y,z||(y==='ratings'||y==='ask'?preferred:undefined),q),
    preview:()=>previewView(f,y,z,q),
    home:()=>home(f),standings:()=>standingsPage(f),scores:()=>scoresPage(f,oldScores?year:y,oldScores?y:z),
    owners:()=>ownerList(f),team:()=>Object.hasOwn(owners,x)?profileView(x,f):ownerList(f),
    compare:()=>compare(a,b,f,scope),history:()=>historyPage(f,y),records:()=>recordPage(f),
    analytics:()=>analyticsView(f,y,z,q),trades:()=>archivePage(archive),
    draft:()=>archivePage(archive),about,playoffs:()=>playoffView(f,y,z),
    hall:()=>hallView(f),recaps:()=>recapsView(f,y,z),assets:()=>assetsView(f,y,z,q,gradeScope,pickNo),
    network:()=>networkView(f,y,z),lineups:()=>lineupView(f,y)
  };
  menu(false);
  const heading=renderNavigation(page,f,x,oldScores?year:y,oldScores?y:z,q,gradeScope);
  $('content').innerHTML=content[page]();
  document.title=(page==='team'?(owners[x]?.owner||'Owners'):heading||pages[page]||'Players & picks')+' · THIS LEAGUE.';
  $('content').onclick=null;
  if(page==='match')bindMatch(f,y,z,chosen);
  if(page==='double')bindDouble(f,y,z,chosen);
  if(page==='charts')bindCharts(f,y,z,chosen);
  if(page==='rewind')bindRewind(f,y,z,chosen);
  if(page==='offseason')bindOffseason(f,y,z,chosen);
  if(page==='legends')bindLegends(f,y,z,y&&y!=='lineup'?q:chosen);
  if(page==='wrapped')bindWrapped(f,y,z||preferred,q);
  if(page==='box')bindBox(f,y,z,q);
  if(page==='players')bindPlayers(f,y,z,q);
  if(page==='office')bindOffice(f,y,z,q);
  if(page==='insider')bindInsider();
  syncInsider(page,f,y,z,q);
  if(page==='verdicts')bindVerdicts(f,gradeScope);
  if(page==='cross')bindCross(f,y,z,chosen);
  if(page==='race')bindRace(f,y,z,chosen);
  if(page==='club')bindClub(f,y,z,q);
  if(page==='museum')bindMuseum(f,y,z,q);
  if(page==='preview')bindPreview(f,y,z,q);
  if(page==='home'){bindAsk(f);bindDeskHome(f);}
  if(page==='standings')bindStandings();
  if(page==='scores'&&$('scoreYear')){
    $('scoreYear').onchange=$('scoreWeek').onchange=()=>{
      location.hash=`scores/${f}/${$('scoreYear').value}/${$('scoreWeek').value}`;
    };
  }
  if(page==='history'&&$('historyYear'))$('historyYear').onchange=()=>{location.hash='history/'+f+'/'+$('historyYear').value;};
  if(page==='compare'){
    bindDeskCompare(a,b,f);
    const run=()=>{location.hash=`compare/${$('first').value}/${$('second').value}/${f}/${scope}`;};
    $('first').onchange=$('second').onchange=run;
  }
  if(page==='analytics')bindAnalytics(f,y,z,q);
  if(page==='recaps')bindRecaps(f,y,z);
  if(page==='playoffs')bindPlayoffs(f,y,z);
  if(page==='lineups')bindLineup(f,y);
  if(page==='assets')bindAssets(f,gradeScope);
  if(page==='network')bindNetwork(f,y,z);
  if(archive)bindArchive(archive);
  $('content').focus({preventScroll:true});
  window.scrollTo(0,0);
}
async function boot(){
  const data=JSON.parse($('snapshot').textContent);
  initialize(data);
  $('freshness').textContent='Snapshot · '+day(current.asOf);
  if($('skip'))$('skip').onclick=e=>{e.preventDefault();$('content').focus();};
  $('menu').onclick=()=>menu($('menu').getAttribute('aria-expanded')!=='true');
  $('nav').onclick=e=>{if(e.target.closest('a'))menu(false);};
  document.addEventListener?.('keydown',e=>{
    if(e.key==='Escape'&&$('menu').getAttribute('aria-expanded')==='true'){
      menu(false);
      $('menu').focus();
    }
  });
  window.addEventListener('hashchange',route);
  route();
}
boot().catch(error=>{
  console.error(error);
  $('content').innerHTML=empty('The league archive could not load. Please refresh or reopen the complete preview.');
});
