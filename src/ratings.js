'use strict';

// Each comparison uses only managers from the same competition and season.
const gmSkills=[
  ['Drafting',20,'Draft scout'],['Trading',20,'Dealmaker'],['Lineups',15,'Lineup ace'],
  ['Pickups',15,'Waiver hawk'],['Regular season',15,'Season leader'],['Playoffs',15,'Closer']
];
function gmRank(value,pool){
  if(!Number.isFinite(value))return null;
  const valid=pool.filter(Number.isFinite);
  if(valid.length<2)return null;
  const below=valid.filter(v=>v<value).length,ties=valid.filter(v=>v===value).length;
  return (below+(ties-1)/2)/(valid.length-1);
}
function gmOverall(scores){
  const indices=scores.flatMap((n,i)=>Number.isFinite(n)?[i]:[]);
  return indices.length>=4?Math.round(sum(indices,i=>scores[i]*gmSkills[i][1])/sum(indices,i=>gmSkills[i][1])):null;
}
function gmSeason(s,trades){
  const l=s.league,y=s.year,db=officeData(l,y),snap=offseasonSnap(s);
  const lu=lineups.seasons.find(v=>v.year===y&&v.league===l);
  if(!db||!snap||!lu||!db.through||!boxSeason(l,y))return [];
  if(db.through!==snap.through||lu.through!==snap.through)return [];
  const draft=draftReport(snap)?.classes||[];
  const lineup=lineupRankings(lu);
  const pickups=officeScore(db).starts.filter(v=>v.year===y&&v.add?.year===y&&officeWireType(v.add.type));
  const deals=trades.filter(r=>r.t.league===l&&r.t.year===y&&!r.reason);
  const rows=s.results.map(r=>{
    const id=r.teamId,n=r.wins+r.losses+(r.ties||0);
    const sides=deals.flatMap(t=>t.sides.filter(v=>v.id===id&&Number.isFinite(v.margin)));
    const w=sides.filter(a=>a.margin>0).length,t=sides.filter(a=>!a.margin).length;
    const ratio=lineup.find(a=>a.id===id&&a.best>0&&a.weekly.length===lu.through)?.ratio;
    const coverage=boxSeason(l,y).weeks.slice(0,db.through).filter(w=>w?.[id]?.length).length;
    const wire=Object.hasOwn(db.rosters,id)&&coverage===db.through?sum(pickups.filter(v=>v.owner===id),v=>Math.round(v.points*100)):null;
    const picks=draft.find(a=>a.id===id&&a.n);
    return {s,id,raw:[picks?.score,sides.length?(w+t/2)/sides.length:null,ratio,wire,n?(r.wins+(r.ties||0)/2)/n:null,
      r.place>0?7-Math.min(7,r.place):null],
      evidence:[picks?.grade,wl({w,l:sides.length-w-t,t}),pct(ratio,1),wire==null?'':fixed(wire/100)+' pts',
        wl({w:r.wins,l:r.losses,t:r.ties}),r.place>6?'Missed':'#'+r.place],
      paths:[dvPath(s,id,'career'),'verdicts/'+l+'/'+y+'/'+id,'lineups/'+l+'/'+y,'office/'+l+'/wire/'+y+'/'+id,
        'museum/'+l+'/yearbook/'+y+'/'+id,'playoffs/'+l+'/'+y+'/championship']};
  });
  return rows.map(row=>{
    const scores=row.raw.map((v,i)=>{
      const rank=gmRank(v,rows.map(r=>r.raw[i]));
      return rank==null?null:Math.round(50+49*rank);
    });
    return {...row,scores,overall:gmOverall(scores)};
  });
}

// Render from immutable snapshots. Reinitializing the site invalidates the cache.
const gmCache=new WeakMap();
function gmTable(f){
  if(!gmCache.has(snapshots)){
    const trades=tradeRecords('both','all').rows;
    gmCache.set(snapshots,completed.flatMap(s=>gmSeason(s,trades)));
  }
  const seasons=gmCache.get(snapshots).filter(r=>inFormat(r.s,f)&&r.overall!=null);
  return teams.flatMap(({id})=>{
    const log=seasons.filter(r=>r.id===id);
    if(!log.length)return [];
    const scores=gmSkills.map((_,i)=>{
      const values=log.map(r=>r.scores[i]).filter(Number.isFinite);
      return values.length?Math.round(sum(values,v=>v)/values.length):null;
    });
    return [{id,log,scores,overall:gmOverall(scores)}];
  }).sort((a,b)=>b.overall-a.overall||b.log.length-a.log.length||name(a.id).localeCompare(name(b.id)));
}
function gmArt(row,f){
  const {id,scores,overall}=row,palette=museumPalette(id);
  const {field,trim}=palette;
  return museumArt(museumTeam(id)+' · GM report card',`
    <path fill="${field}" d="M32 104H568V360L32 450Z"/><path fill="url(#mu-dots)" d="M32 104H568V360L32 450Z"/>
    <path d="M32 448L568 358" stroke="${trim}" stroke-width="7"/>
    ${museumType('Unofficial GM rating   /   '+(f==='both'?'Both leagues':labels[f]),78,23)}
    <g transform="translate(242 123) rotate(-7 155 120) scale(.80)">${museumHelmet(id)}</g>
    ${museumType(overall,297,132,'#fff',148,208)}${museumType('Overall',337,24,'#fff',148,186)}
    ${museumType(museumTeam(id),505,74)}
    ${scores.map((n,i)=>{
      const x=124+(i%3)*176,y=591+Math.floor(i/3)*104;
      return museumType(n??'—',y,52,'#ffdb70',x,145)+museumType(gmSkills[i][0],y+28,17,'#fff',x,158);
    }).join('')}`,palette);
}
function gmView(f,z){
  const all=gmTable(f);
  if(!all.length)return empty('No completed seasons with enough grading data.');
  const selected=all.find(r=>r.id===z);
  if(!selected&&teams.some(t=>t.id===z))return empty('No qualifying seasons for '+name(z)+' here.')+museumLinks([['#museum/'+f+'/ratings/all','View GM standings']]);
  const row=selected||all[0],{id,log,scores}=row;
  const route=k=>'#museum/'+f+'/ratings/'+k;
  const order=scores.map((v,i)=>({v,i})).filter(a=>a.v!=null).sort((a,b)=>b.v-a.v);
  const skillsAt=n=>order.filter(a=>a.v===n).map(a=>gmSkills[a.i][0]).join(' &amp; ');
  const tags=order.filter(a=>a.v>=85).map(a=>gmSkills[a.i][2]);
  const years=museumYears(log.map(t=>t.s));
  const ranks=all.filter(v=>v.overall>row.overall).length+1;
  return '<div class="mu-controls">'+choose('GM report card','gm-who',all.map(r=>[r.id,museumTeam(r.id)]),id)+'</div>'+
    museumStudio(gmArt(row,f),'jet-lag-gm-'+f+'-'+id,`
      ${kicker('Unofficial · '+labels[f]+' · '+(years.length>1?years.at(-1)+'–':'')+years[0])}
      <h2>${owner(id,f)} · ${all.filter(r=>r.overall===row.overall).length>1?'Tied for ':''}#${ranks} of ${all.length}</h2>
      <p>Based on ${log.length} completed league season${log.length===1?'':'s'}. ${tags.length?'Earned badges · '+tags.join(' · '):''}</p>
      <p><b>Strongest</b> · ${skillsAt(order[0].v)} (${order[0].v})<br><b>Room to improve</b> · ${skillsAt(order.at(-1).v)} (${order.at(-1).v})</p>
      <div class="mu-sources">${log.map(r=>`<a href="${museumUrl(r.s,id)}">${season(r.s)} · ${r.overall} overall</a>`).join('')}</div>`)+
    section('How '+name(id)+' earned it')+
    '<p class="fine">Each score links to the underlying record. Dynasty outcomes can change as more games are played.</p>'+
    table(['Season','GM',...gmSkills.map(k=>k[0])],log.map(r=>tr(season(r.s),r.overall,...r.scores.map((n,i)=>n==null?'—':`<a href="#${r.paths[i]}"><b>${n}</b><small>${r.evidence[i]}</small></a>`))))+
    section('GM standings')+
    table(['Owner','GM','Seasons',...gmSkills.map(k=>k[0])],all.map(r=>tr(`<a href="${route(r.id)}">${name(r.id)}</a>`,`<b>${r.overall}</b>`,r.log.length,...r.scores.map(n=>n??'—'))))+
    `<details class="box jl-note"><summary>How the ratings work</summary>
      <p>Each skill ranks from 50 to 99 against that season’s league. Ties split ranks. Career scores average the displayed season ratings for each skill, then weight those averages. At least four skills are required. Missing skills drop out and the other weights scale up. Badges start at 85.</p>
      <p>Draft class score and share of graded trades won each count 20%. Trades use starter points, with ties worth half a win. Unresolved deals stay out. Lineup efficiency, starter points from same-season pickups, regular-season win rate and playoff finish each count 15%. All non-playoff teams tie in that category.</p>
      <p>Only completed seasons with roster and lineup records qualify. Both counts each league season separately. Small samples, especially a single trade, can swing the ratings.</p></details>`;
}

function dynastyGrades(s){
  const {picks}=offseasonCapital(s);
  const scores=allPlay(offseasonSnap(s));
  const rows=offseasonOwners(s).map(id=>{
    const team=scores.find(t=>t.id===id);
    const players=s.rosters[id].flatMap(pid=>{
      const value=market?.latest?.players?.[pid]?.[3];
      return Number.isFinite(value)?[{pid,value}]:[];
    }).sort((a,b)=>b.value-a.value);
    const assets=picks.filter(p=>p.id===id&&p.y<=s.year+2).map(p=>({
      ...p,quote:market?.trades?.future?.['pick:'+p.y+':'+p.r]
    }));
    const capital=assets.every(a=>Number.isFinite(a.quote?.[0]))?sum(assets,a=>a.quote[0]):null;
    const core=players.length>=10?sum(players.slice(0,10),a=>a.value):null;
    return {id,players,assets,capital,core,avg:team&&s.through?team.pf/s.through:null};
  });
  for(const r of rows){
    const rank=k=>gmRank(r[k],rows.map(t=>t[k]));
    const core=rank('core'),capital=rank('capital');
    r.now=rank('avg');
    r.draft=capital;
    r.future=core==null||capital==null?null:.7*core+.3*capital;
    r.outlook=r.now==null||r.future==null?'Incomplete':r.now>=.5?
      (r.future>=.5?'Contender':'Win now'):(r.future>=.5?'Building':'Retool');
  }
  return rows.sort((a,b)=>(b.now??-1)-(a.now??-1)||a.id.localeCompare(b.id));
}
function dynastyView(s,id){
  const rows=dynastyGrades(s);
  const path=k=>'#offseason/dynasty/grades/'+s.year+'/'+k;
  const who=rows.find(r=>r.id===id);
  const grade=x=>x==null?'—':x>=.8?'A':x>=.6?'B':x>=.4?'C':x>=.2?'D':'F';
  const dot=(r,i)=>{
    if(r.future==null||r.now==null)return '';
    const text=name(r.id)+' · Win now '+grade(r.now)+' · Future '+grade(r.future);
    return `<a href="${path(r.id)}" aria-label="${text}" class="jl-dot${r===who?' jl-active':''}" style="left:${6+88*r.now}%;bottom:${9+82*r.future}%">${i+1}</a>`;
  };
  const card=r=>`<div class="box jl-note">
      ${kicker(r.outlook+' · '+r.players.length+' of '+s.rosters[r.id].length+' players priced')}
      <h3>${owner(r.id,'dynasty')}</h3><p>${r.avg==null?'No scores':fixed(r.avg)+' PPG'} · Top 10 value ${marketNumber(r.core)} · Picks ${marketNumber(r.capital)}</p>
      ${r.players.slice(0,10).map(p=>`<div class="jl-stat">${offseasonPlayer(s,p.pid)} <b>${marketNumber(p.value)}</b></div>`).join('')}
      <details><summary>${r.assets.length} picks in the next two drafts</summary>${r.assets.map(a=>`<p>${a.y} R${a.r} (${name(a.origin)}) · ${marketNumber(a.quote?.[0])} ${a.quote?day(a.quote[1]):''}</p>`).join('')}</details>
      ${museumLinks([['#offseason/dynasty/window/'+s.year+'/'+r.id,'Core ages'],['#offseason/dynasty/picks/'+s.year+'/'+r.id,'Future picks']])}</div>`;
  return offseasonLead(season(s)+' · Week '+s.through,'Who’s built to last?',
    'Win now measures scoring this season. Future combines the market value of a team’s core with its picks in the next two drafts. Select a number or an owner to see the assets.')+
    `<div class="jl-plotgrid"><div class="box jl-note"><b>↑ Future strength</b>
      <div class="jl-plot">${rows.map(dot).join('')}</div><b>Win now →</b>
      <p class="fine">Numbers match the team rankings. The lines mark the midpoint of each scale.</p></div>
      ${who?card(who):`<div class="box jl-note"><h3>Team outlook</h3>${rows.map((r,i)=>`<div class="jl-stat"><a href="${path(r.id)}">${i+1}. ${name(r.id)}</a> <b>${r.outlook}</b></div>`).join('')}</div>`}</div>
      ${who?'<div class="jumpLinks"><a href="'+path('all')+'">All teams →</a></div>':''}
      ${table(['#','Owner','PPG','Top 10 value','Pick value','Now','Future','Picks','Outlook'],rows.map((r,i)=>tr(i+1,`<a href="${path(r.id)}">${name(r.id)}</a>`,r.avg==null?'—':fixed(r.avg),marketNumber(r.core),marketNumber(r.capital),grade(r.now),grade(r.future),grade(r.draft),r.outlook)))}
      <div class="box jl-note">${marketCredit} · ${market?.latest?.asOf?day(market.latest.asOf):'No player quotes'}
      <p>Unofficial league grades. Win now ranks regular-season points per game. Future weights the league rank of the ten most valuable priced players at 70% and the rank of next-two-draft pick value at 30%. Future picks use year and round estimates. Select a team for dates and coverage.</p>
      <p>Rank scores run from 0 to 100 with shared ranks for ties. A starts at 80, B at 60, C at 40 and D at 20. Outlook splits both scales at 50. Fewer than ten quotes or any missing pick price leaves the future grade open.</p></div>`;
}
