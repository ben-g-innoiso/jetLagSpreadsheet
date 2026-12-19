'use strict';

function bxData(){
  return typeof boxes==='undefined'||!boxes?{seasons:[],players:{}}:boxes;
}
function bxLink(id,f){
  return id==='0'?'Open slot':`<a href="#players/${f}/${encodeURIComponent(id)}">${esc(bxData().players[id]?.[0]||id)}</a>`;
}
function bxSlot(v){return v==='SUPER_FLEX'?'SF':v;}
function bxGames(s,w){
  const find=v=>v.league===s.league&&v.year===s.year;
  const snapshot=snapshots.find(find);
  if(w<=snapshot?.through)return snapshot.games.filter(v=>v[0]===w).map(([,a,b,x,y])=>({a,b,x,y}));
  const post=postseason?.seasons.find(find);
  return post?['winners','losers'].flatMap(side=>post[side].filter(g=>g.week===w&&g.winner).map(g=>({...g,side}))):[];
}
function bxGameLabel(g){
  return !g.side?'Regular season':g.side==='losers'?'Toilet Bowl':g.place===1?'Championship':
    g.place===3?'Third place':g.place===5?'Fifth place':'Playoffs';
}
function bxPoints(rows){return sum(rows,v=>v.cents)/100;}

// Seat each higher-scoring candidate if a chain of moves can free an
// eligible slot, keeping the other players in the lineup. Actual starts
// retain eligibility in their original slot after a position change.
function bxSeat(slots,players){
  const assignment=Array(slots.length).fill(null);
  function place(p,seen){
    for(const [i,slot] of slots.entries()){
      if(seen.has(i))continue;
      const eligible=slot==='SUPER_FLEX'?['QB','RB','WR','TE']:slot==='FLEX'?['RB','WR','TE']:[slot];
      if(p.index!==i&&!eligible.includes(p.pos))continue;
      seen.add(i);
      if(!assignment[i]||place(assignment[i],seen)){
        assignment[i]=p;
        return true;
      }
    }
    return false;
  }
  for(const p of players)place(p,new Set());
  return assignment.every(Boolean)?assignment:null;
}
function bxAnalyze(slots,row,players=bxData().players){
  const roster=row.map(([id,v],index)=>({id,cents:Math.round(v*100),index,pos:players[id]?.[1]}));
  const desc=(a,b)=>b.cents-a.cents;
  const starters=roster.slice(0,slots.length),bench=roster.slice(slots.length).sort(desc);
  const optimal=bxSeat(slots,roster.slice().sort(desc))||starters;
  let swap=null;
  for(const add of bench)for(const drop of starters){
    const gain=add.cents-drop.cents;
    if(gain<=(swap?.gain||0))continue;
    const trial=starters.map(v=>v===drop?add:v);
    if(bxSeat(slots,trial))swap={add,drop,gain};
  }
  return {starters,bench,optimal,swap};
}
function bxCard(s,w,id,score,opponent,scores){
  const {league,year,slots}=s;
  const row=s.weeks[w-1][id],{starters,optimal,swap,bench}=bxAnalyze(slots,row);
  const raw=bxPoints(starters),best=bxPoints(optimal);
  const wins=scores.filter(v=>v<score).length,losses=scores.filter(v=>v>score).length;
  const record=wl({w:wins,l:losses,t:scores.length-wins-losses-1});
  const lift=swap?swap.gain/100:0;
  const swing=score===raw&&score<opponent&&swap&&Math.round(score*100)+swap.gain>=Math.round(opponent*100);
  const insight=swap?`${bxLink(swap.add.id,league)} for ${bxLink(swap.drop.id,league)} adds <b>${fixed(lift)}</b> points${swing?
    (Math.round(score*100)+swap.gain===Math.round(opponent*100)?' and ties the score':' and puts this team ahead'):''}.`:'No single substitution improves this lineup.';
  return {id,score,raw,starters,bench,optimal,best,
    head:`<div><div>${owner(id,league)}</div><strong class="${score>opponent?'bx-lead':''}">${fixed(score)}</strong>
      <small>All-play ${record} · #${losses+1} of ${scores.length}</small></div>`,
    note:raw===score?'':`<p class="notice">${name(id)} scored ${fixed(raw)} from starters. The commissioner set the official total to ${fixed(score)}. <a href="#about">Score adjustments</a></p>`,
    analysis:`<article class="box bx-call"><h3>${owner(id,league)}</h3>
      <div>${stat('Starters',fixed(raw))}${stat('Optimal',fixed(best))}${stat('Gap',fixed(best-raw))}</div>
      ${kicker('Best single swap')}<p>${insight}</p>
      ${w<=14?`<a href="#lineups/${league}/${year}">Season efficiency ›</a>`:''}</article>`};
}
function bxLineup(s,a,b,kind){
  const active=kind!=='bench',left=a[kind],right=b[kind];
  const row=(r,i)=>{
    const p=r[i];
    if(!p)return '<td></td><td></td>';
    const points=`<td><b>${fixed(p.cents/100)}</b></td>`;
    const label=`<td>${bxLink(p.id,s.league)}<small>${esc(p.pos||'')}${kind==='optimal'&&p.index>=s.slots.length?' · In':''}</small></td>`;
    return r===left?label+points:points+label;
  };
  const total=r=>`<td colspan="2">${fixed(bxPoints(r))}</td>`;
  return `<div class="box bx-field"><table><colgroup><col><col class="bx-pts"><col class="bx-slot"><col class="bx-pts"><col></colgroup><thead><tr><th colspan="2">${name(a.id)}</th><th scope="col">${active?'Slot':'Rank'}</th><th colspan="2">${name(b.id)}</th></tr></thead>
    <tbody>${Array.from({length:Math.max(left.length,right.length)},(_,i)=>`<tr>${row(left,i)}
      <th scope="row">${active?esc(bxSlot(s.slots[i])):i+1}</th>${row(right,i)}</tr>`).join('')}</tbody>
    <tfoot><tr>${total(left)}<th scope="row">Total</th>${total(right)}</tr></tfoot></table></div>`;
}
function bxPositions(a,b){
  const positions=['QB','RB','WR','TE','K','DEF'];
  const totals=(side,pos)=>bxPoints(side.starters.filter(p=>p.pos===pos));
  const data=positions.filter(p=>[...a.starters,...b.starters].some(v=>v.pos===p)).map(pos=>[pos,totals(a,pos),totals(b,pos)]);
  const max=Math.max(1,...data.flatMap(([,x,y])=>[x,y]));
  const bar=v=>`<span><i style="width:${Math.max(0,v/max*100)}%"></i></span>`;
  return `<div class="box bx-pos"><div><b>${name(a.id)}</b><b>${name(b.id)}</b></div>
    ${data.map(([pos,x,y])=>`<div>${fixed(x)}${bar(x)}<b>${pos}</b>${bar(y)}${fixed(y)}</div>`).join('')}</div>`;
}
function boxView(f,y,z,q){
  const seasons=bxData().seasons.filter(s=>s.weeks.length);
  const selected=seasons.filter(s=>s.year===Number(y)&&s.weeks[Number(z)-1]?.[q]);
  const league=formats.includes(f)?f:selected[0]?.league||seasons[0]?.league;
  const list=seasons.filter(s=>league===s.league).sort((a,b)=>b.year-a.year);
  const s=list.find(v=>v.year===Number(y))||list[0];
  const noData=()=>title('Scoreboard','Box scores')+empty('No settled matchups available.');
  if(!s)return noData();
  const week=Number(z),w=Number.isInteger(week)&&s.weeks[week-1]?week:s.weeks.length;
  const slate=bxGames(s,w).filter(v=>s.weeks[w-1][v.a]&&s.weeks[w-1][v.b]);
  if(!slate.length)return noData();
  const requested=slate.find(v=>v.a===q||v.b===q);
  const game=requested||slate.slice().sort((a,b)=>Math.abs(a.x-a.y)-Math.abs(b.x-b.y))[0];
  const {a,b,x,y:other,side}=game;
  const focus=requested?q:a;
  const scores=slate.flatMap(g=>[g.x,g.y]);
  const left=bxCard(s,w,a,x,other,scores),right=bxCard(s,w,b,other,x,scores);
  const board=slate.map(g=>`<a href="#box/${league}/${s.year}/${w}/${g.a}"${g===game?' aria-current="true"':''}>${
    [[g.a,g.x,g.y],[g.b,g.y,g.x]].map(([id,v,u])=>`<span class="${v>u?'winner':''}"><span>${name(id)}</span><b>${fixed(v)}</b></span>`).join('')}</a>`).join('');
  const pairings=games.filter(g=>g.league===league&&(g.year<s.year||g.year===s.year&&g.week<=w)&&
    ((g.a===a&&g.b===b)||(g.b===a&&g.a===b)));
  const record={w:0,l:0,t:0};
  for(const g of pairings)record[g.x===g.y?'t':(g.x>g.y)===(a===g.a)?'w':'l']++;
  const warning=(Number(y)>0&&s.year!==Number(y))||(week>0&&week!==w)||(q&&Object.hasOwn(owners,q)&&!requested);
  const recap=side?`playoffs/${league}/${s.year}/${side==='winners'?'championship':'consolation'}`:`recaps/${league}/${s.year}/${w}`;
  return `<div class="bx-wrap">${title(season(s)+' · Week '+w,'Box scores')}
    <div class="bx-toolbar">${tabs(league,formats,v=>'box/'+v+'/'+s.year+'/'+w+'/'+focus)}
      ${choose('Season','bxYear',list.map(v=>[v.year,v.year]),s.year)}
      ${choose('Week','bxWeek',s.weeks.map((_,i)=>[i+1,'Week '+(i+1)]),w)}</div>
    ${warning?'<p class="strip">That matchup is unavailable. Showing a settled game from the selected league.</p>':''}
    <div class="slate bx-slate"><div>${board}</div></div>
    <section class="bx-score"><a href="#${recap}">${bxGameLabel(game)} · Week ${w} ${side?'bracket':'recap'} ›</a>
      <div>${left.head}<b>FINAL</b>${right.head}</div>
      <p>${x===other?'Level scores':fixed(Math.abs(x-other))+' point margin'}${side==='losers'?' · Lower score advances in the Toilet Bowl':''}</p>
      <a href="#match/${league}/${s.year}/${w}/${focus}">Matchup Center</a> · <a href="#compare/${a}/${b}/${league}">Head to head · ${name(a)} ${wl(record)} in regular-season meetings through this week ›</a></section>
    ${left.note}${right.note}
    ${section('Lineup decisions','players/'+league,'Player logs ›')}
    <div class="split">${left.analysis}${right.analysis}</div>
    <p class="fine bx-note">Optimal lineups and swaps use the full roster, including possible IR and taxi players. Slots can shift. We use current eligibility and honor recorded starts. A move may have been unavailable at kickoff. All-play compares official scores across this week’s ${scores.length} teams with settled games.</p>
    ${section('Starters')}<p class="fine">Select any player for their game log.${s.slots.includes('SUPER_FLEX')?' SF is the superflex slot.':''}</p>${bxLineup(s,left,right,'starters')}
    <details class="bx-detail"><summary>See optimal starters</summary>${bxLineup(s,left,right,'optimal')}</details>
    ${section('Starter points by position')}${bxPositions(left,right)}
    ${section('Bench & reserves')}<p class="fine">Sorted by points. Sleeper groups all non-starters together.</p>${bxLineup(s,left,right,'bench')}</div>`;
}
function bindBox(f,y,z,q){
  const select=$('bxYear'),week=$('bxWeek');
  if(!select||!week)return;
  const selected=bxData().seasons.find(s=>s.year===Number(y)&&s.weeks[Number(z)-1]?.[q]);
  const league=formats.includes(f)?f:selected?.league||bxData().seasons[0]?.league;
  select.onchange=week.onchange=()=>{
    const s=bxData().seasons.find(s=>s.league===league&&s.year===Number(select.value));
    if(!s)return;
    const w=Number(week.value);
    const target=Number.isInteger(w)&&s.weeks[w-1]?w:s.weeks.length;
    location.hash=`#box/${league}/${s.year}/${target}${q&&Object.hasOwn(owners,q)?'/'+q:''}`;
  };
}

// Logs record one observation per league game. The same NFL performance
// may count twice for different managers or with different scoring rules.
function bxOffice(s){
  return typeof office==='undefined'?undefined:office?.seasons?.find(v=>v.year===s.year&&v.league===s.league);
}
function bxIndex(f){
  const db=new Map();
  function ensure(id){
    if(id==='0'||!Object.hasOwn(bxData().players,id))return;
    if(!db.has(id)){
      const [label,pos,age]=bxData().players[id];
      db.set(id,{id,label,pos,age,rows:[],events:[],starts:0,points:0});
    }
    return db.get(id);
  }
  for(const s of bxData().seasons.filter(s=>inFormat(s,f))){
    const o=bxOffice(s);
    const snapshot=snapshots.find(v=>v.year===s.year&&v.league===s.league);
    for(const [id,n] of Object.entries(o?.draft||{})){
      const pick=snapshot?.draft.find(v=>v[0]===n);
      if(pick)ensure(id)?.events.push({s,pick});
    }
    for(const id of Object.values(o?.rosters||{}).flat())ensure(id);
    for(const m of o?.moves||[]){
      for(const id of m.drops||[])ensure(id);
      for(const id of m.adds||[]){
        const p=ensure(id);
        if(p&&m.type==='trade')p.events.push({s,trade:m});
      }
    }
    s.weeks.forEach((week,i)=>{
      for(const g of bxGames(s,i+1)){
        for(const [team,opp,x,y] of [[g.a,g.b,g.x,g.y],[g.b,g.a,g.y,g.x]]){
          const row=week[team];
          if(!row)continue;
          const raw=sum(row.slice(0,s.slots.length),v=>Math.round(v[1]*100));
          row.forEach(([id,pts],j)=>{
            const p=ensure(id);
            if(!p)return;
            const slot=s.slots[j],cents=Math.round(pts*100),margin=Math.round(x*100)-Math.round(y*100);
            const adjusted=raw!==Math.round(x*100);
            if(slot){p.starts++;p.points+=cents;}
            p.rows.push({s,team,opp,w:i+1,slot,pts,margin,adjusted,label:bxGameLabel(g),
              decisive:slot&&!adjusted&&Math.sign(margin)!==Math.sign(margin-cents)});
          });
        }
      }
    });
  }
  return [...db.values()].sort((a,b)=>b.points-a.points||b.starts-a.starts||a.label.localeCompare(b.label));
}
function bxClean(s){return String(s).toLowerCase().replace(/[^a-z0-9]/g,'');}
function bxResults(db,f,query,position,limit){
  const q=bxClean(query);
  const list=db.filter(p=>(!q||bxClean(p.label).includes(q)||bxClean(p.id)===q)&&(position==='all'||position===p.pos));
  if(!list.length)return empty('No players match. Try a surname or another position.');
  const items=list.slice(0,limit);
  return `<p class="fine bx-note">Showing ${items.length} of ${list.length} players and defenses, ordered by starter points.</p>
    <div class="box bx-directory">${table(['Player','Pos','Starts','Points','Per start'],items.map(p=>tr(
      bxLink(p.id,f),esc(p.pos),p.starts,fixed(p.points/100),p.starts?fixed(p.points/100/p.starts):'—')))}</div>
    ${items.length<list.length?'<button type="button" class="bx-more" id="bxExpand">Show more players</button>':''}`;
}
function bxEvents(p){
  const events=p.events.map(({s,pick,trade})=>{
    if(trade)return {date:trade.date,html:`<li><span>${day(trade.date)} · ${labels[s.league]} trade to</span>${owner(trade.owner,s.league)}
      <a href="#assets/${s.league}/tree/${encodeURIComponent(trade.id)}">Trade tree ›</a></li>`};
    const [n,r,id,v]=pick;
    return {date:s.year+'-01-01',html:`<li><span>${season(s)} · Round ${r} · #${n}</span>${owner(id,s.league)}
      <a href="#assets/${s.league}/player/${esc(encodeURIComponent(typeof assetKey==='function'?assetKey(v):v))}">Draft history ›</a>
      <a href="#assets/${s.league}/grades/${s.year}/${id}/career/${n}">Pick breakdown ›</a></li>`};
  });
  if(!events.length)return '';
  return section('Drafts & trades')+`<ul class="box bx-events">${events.sort((a,b)=>b.date.localeCompare(a.date)).map(e=>e.html).join('')}</ul>`;
}
function bxLog(p,f,seasonYear,who){
  const years=[...new Set(p.rows.map(r=>r.s.year))].sort((a,b)=>b-a);
  const y=years.includes(Number(seasonYear))?Number(seasonYear):'all';
  const id=teams.some(t=>t.id===who)?who:'all';
  const list=p.rows.filter(r=>(y==='all'||r.s.year===y)&&(id==='all'||id===r.team||id===r.opp&&r.slot))
    .sort((a,b)=>b.s.year-a.s.year||b.w-a.w||a.s.league.localeCompare(b.s.league));
  const counts=new Map();
  for(const r of p.rows){
    const key=r.s.league+'/'+r.team;
    if(!counts.has(key))counts.set(key,{league:r.s.league,team:r.team,starts:0,weeks:0,cents:0});
    const c=counts.get(key);c.weeks++;
    if(r.slot){c.starts++;c.cents+=Math.round(100*r.pts);}
  }
  const top=p.rows.filter(r=>r.slot).sort((a,b)=>b.pts-a.pts)[0];
  const url=r=>`#box/${r.s.league}/${r.s.year}/${r.w}/${r.team}`;
  const stats=metrics(stat('Roster weeks',p.rows.length,'Settled games'),stat('Starts',p.starts,pct(p.starts,p.rows.length)+' of weeks'),
    stat('Starter points',fixed(p.points/100),p.starts?fixed(p.points/100/p.starts)+' per start':''),
    stat('Best start',top?fixed(top.pts):'—',top?`<a href="${url(top)}">${season(top.s)} · W${top.w}</a>`:''));
  const controls=`<div class="bx-toolbar">${choose('Season','bxLogYear',[['all','All seasons'],...years.map(v=>[v,v])],y)}
    ${choose('Played for or against','bxLogOwner',ownerChoices(true),id)}
    ${choose('Role','bxLogRole',[['all','All roles'],['start','Starts'],['bench','Bench'],['swing','Result changes at zero']],'all')}</div>`;
  const rows=list.map(r=>{
    const result=r.margin===0?'T':r.margin>0?'W':'L';
    const perspective=id==='all'?'':id===r.team?'For · ':'Against · ';
    const caption=r.label==='Regular season'?'':`<small>${r.label}</small>`;
    return `<tr data-bx-role="${!r.slot?'bench':r.decisive?'swing':'start'}">
      <td><a href="${url(r)}">${season(r.s)} · W${r.w}</a>${caption}</td>
      <td>${perspective}${owner(r.team,r.s.league)}<small>vs ${owner(r.opp,r.s.league)}</small></td>
      <td>${r.slot?esc(bxSlot(r.slot)):'Bench'}</td>
      <td><b>${fixed(r.pts)}</b>${r.decisive?'<small>Decisive</small>':''}</td>
      <td>${result} ${fixed(Math.abs(r.margin)/100)}${r.adjusted?'<small>Adjusted</small>':''}</td></tr>`;
  });
  return stats+`<p class="fine">Each league counts separately. Totals cover settled regular-season and postseason games. A zero may reflect inactivity. Bench includes reserves.</p>`+
    (counts.size?section('By owner')+`<div class="box bx-directory">${table(['Team','Weeks','Starts','Points','Per start'],
      [...counts.values()].sort((a,b)=>b.cents-a.cents).map(c=>tr(`${owner(c.team,c.league)}<small>${labels[c.league]}</small>`,c.weeks,c.starts,fixed(c.cents/100),c.starts?fixed(c.cents/100/c.starts):'—')))}</div>`:'')+
    bxEvents(p)+section('Game log')+controls+
    `<p class="fine bx-note">The margin is from the roster owner’s side. “Decisive” means a zero would change the score result, including a tie, with all other points fixed. Adjusted teams are excluded. The lower score advances in the Toilet Bowl.</p>
    <p id="bxLogCount" class="fine bx-note" aria-live="polite">${rows.length} matching games</p>`+
    (rows.length?`<div class="box bx-log" id="bxLog">${table(['Game','Owner','Slot','Points','Result'],rows)}</div>`:empty('No settled games match these filters.'));
}
function playersView(f,y,z,q){
  f=formats.includes(f)?f:'both';
  const db=bxIndex(f),p=db.find(v=>v.id===y);
  const positions=[...new Set(db.map(p=>p.pos))].sort();
  const finder=`<div class="bx-toolbar"><label>Find a player or defense<input id="bxSearch" type="search" placeholder="Try DJ Moore or New York" autocomplete="off"></label>
    ${choose('Position','bxPos',[['all','All positions'],...positions.map(v=>[v,v])],'all')}
    ${p?`<a href="#players/${f}">All players ›</a>`:''}</div>`;
  const headline=p?title('Player log · '+esc(p.pos),esc(p.label),p.age?'Age at the end of 2026 · '+p.age:''):
    title('League archive','Player logs','Explore every recorded start, bench score and opponent across both leagues.');
  return `<div class="bx-wrap">${headline}${formatTabs('players',f,p?'/'+p.id:'')}
    ${db.length?finder:empty('No player records available.')}
    ${y&&!p&&db.length?'<p class="strip">No record for that player in this format. Search below or change leagues.</p>':''}
    <div id="bxResults" aria-live="polite">${p||!db.length?'':bxResults(db,f,'','all',40)}</div>
    ${p?bxLog(p,f,z,q):''}</div>`;
}
function bindPlayers(f,y){
  const search=$('bxSearch'),position=$('bxPos'),results=$('bxResults');
  if(!search||!position||!results)return;
  f=formats.includes(f)?f:'both';
  const db=bxIndex(f),p=db.find(v=>v.id===y);
  function refresh(limit=40){
    const pos=position.value||'all';
    results.innerHTML=p&&!search.value&&pos==='all'?'':bxResults(db,f,search.value,pos,limit);
    if($('bxExpand'))$('bxExpand').onclick=()=>refresh(limit+80);
  }
  search.oninput=position.onchange=()=>refresh();
  if($('bxExpand'))$('bxExpand').onclick=()=>refresh(120);
  const year=$('bxLogYear'),owner=$('bxLogOwner'),role=$('bxLogRole'),rows=$('bxLog'),count=$('bxLogCount');
  if(!p||!year||!owner)return;
  year.onchange=owner.onchange=()=>{
    const selected=p.rows.some(r=>r.s.year===Number(year.value))?Number(year.value):'all';
    const team=teams.some(t=>t.id===owner.value)?owner.value:'all';
    location.hash=`#players/${f}/${p.id}/${selected}/${team}`;
  };
  if(role&&rows&&count)role.onchange=()=>{
    let visible=0;
    for(const row of rows.querySelectorAll('[data-bx-role]')){
      row.hidden=!(role.value==='all'||role.value===row.dataset.bxRole||role.value==='start'&&row.dataset.bxRole==='swing');
      if(!row.hidden)visible++;
    }
    count.textContent=visible+' matching games';
  };
}
