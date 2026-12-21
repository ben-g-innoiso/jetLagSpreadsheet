'use strict';

const offseasonMenus={
  dynasty:{window:'Team windows',grades:'Team grades',mock:'Mock draft',picks:'Future picks',rookies:'Rookie hit rates',trees:'Trade trees',evolution:'Roster evolution'},
  redraft:{board:'Draft board',mock:'Mock draft',whatif:'What-if redraft',tendencies:'Draft tendencies',wire:'FAAB & pickups'}
};
function offseasonColors(id){
  const p=museumPalette(id);
  return `--os-field:${p.field};--os-trim:${p.trim};--os-ink:${p.ink}`;
}
function offseasonLink(s,mode,id,content=name(id)){
  return `<a class="os-link" style="${offseasonColors(id)}" href="#offseason/${s.league}/${mode}/${s.year}/${id}">${content}</a>`;
}
function offseasonPlayer(s,pid){
  return `<a href="#players/${s.league}/${encodeURIComponent(pid)}">${esc(playerName(pid))}</a>`;
}
function offseasonSnap(s){
  return snapshots.find(v=>v.league===s.league&&v.year===s.year);
}
function offseasonSeasons(s){
  return office.seasons.filter(v=>v.league===s.league&&v.year<=s.year&&boxSeason(v.league,v.year)&&offseasonSnap(v))
    .sort((a,b)=>a.year-b.year);
}
function offseasonOwners(s){
  return Object.keys(s.rosters).sort((a,b)=>name(a).localeCompare(name(b)));
}
function offseasonGrid(cols,rows){
  return rows.length?`<div class="box os-grid">${table(cols,rows)}</div>`:empty('No entries for this selection.');
}
function offseasonLead(label,headline,caption){
  return `<div class="os-lead">${kicker(label)}<h2>${headline}</h2><p>${caption}</p></div>`;
}
function offseasonMeter(n,total,id){
  return `<span class="os-meter" aria-hidden="true" style="${offseasonColors(id)}"><i style="width:${Math.min(100,Math.max(0,100*n/(total||1)))}%"></i></span>`;
}
function offseasonMean(list){
  return list.length?sum(list,n=>n)/list.length:null;
}
function offseasonMedian(list){
  const a=list.filter(Number.isFinite).sort((x,y)=>x-y);
  return a.length?(a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2:null;
}

// The pick belongs to its original seat unless a live transfer says otherwise.
function offseasonCapital(s){
  const years=[...new Set([s.year+1,...s.picks.map(v=>v[0])])].sort((a,b)=>a-b);
  const rounds=Array.from({length:s.rounds},(_,i)=>i+1);
  const seats=offseasonOwners(s);
  const picks=years.flatMap(y=>rounds.flatMap(r=>seats.map(origin=>{
    const current=s.picks.find(([v,n,k])=>v===y&&n===r&&k===origin);
    return {y,r,origin,id:current?.[3]||origin};
  })));
  return {years,rounds,picks};
}
function offseasonWindow(s,id){
  const {picks}=offseasonCapital(s);
  const positions=['QB','RB','WR','TE','K'];
  const rows=allPlay(offseasonSnap(s)).map(t=>{
    const roster=s.rosters[t.id]||[];
    const ages=pos=>roster.flatMap(p=>{
      const [,role,age]=boxes.players[p]||[];
      return (pos?role===pos:positions.slice(0,4).includes(role))&&Number.isFinite(age)?[age]:[];
    });
    const core=ages();
    const firsts=picks.filter(p=>p.id===t.id&&p.y===s.year+1&&p.r===1).length;
    return {...t,firsts,age:offseasonMean(core),count:core.length,byPos:positions.map(pos=>ages(pos)),avg:t.pf/(s.through||1)};
  }).sort((a,b)=>b.avg-a.avg);
  if(!rows.length)return empty('No scores yet this season.');
  const age=offseasonMedian(rows.map(t=>t.age)),avg=offseasonMedian(rows.map(t=>t.avg));
  const dec=x=>x==null?'—':x.toFixed(1);
  const group=t=>t.age===null?4:(t.avg>=avg?0:2)+(t.age>age?1:0);
  const labels=['Young contenders','Win-now contenders','Rebuilding','Retool','Age unknown'];
  const focus=rows.find(t=>t.id===id);
  const headline=t=>`${name(t.id)} · ${labels[group(t)]}`;
  const groups=labels.map((label,i)=>{
    const members=rows.filter(t=>group(t)===i);
    if(i===4&&!members.length)return '';
    return `<section class="box os-window"><h3>${label}</h3>
      <small>${i===4?'No verified core ages':(i<2?'Higher':'Lower')+' scoring · '+(i%2?'Older':'Younger')+' rosters'}</small>
      ${members.map(t=>`<a class="os-team${id===t.id?' os-focus':''}" href="#offseason/dynasty/window/${s.year}/${t.id}" style="${offseasonColors(t.id)}">
      <b>${name(t.id)}</b><span>${dec(t.avg)} PPG</span><span>${dec(t.age)} yrs</span><span>${t.firsts} R1</span></a>`).join('')||'<small>No teams in this group.</small>'}</section>`;
  }).join('');
  const lead=focus?headline(focus):'Who can win now?';
  const profiles=focus?`<div class="os-roster">${positions.map((pos,i)=>{
    const players=s.rosters[id].filter(p=>boxes.players[p]?.[1]===pos).sort((a,b)=>boxes.players[a][2]-boxes.players[b][2]);
    const mean=offseasonMean(rows.flatMap(t=>t.byPos[i]));
    return `<details class="box"><summary>${pos} · ${dec(offseasonMean(focus.byPos[i]))} yrs<small>League ${dec(mean)} · ${players.length} rostered</small></summary>
      ${players.map(p=>`<p>${offseasonPlayer(s,p)} <b>${boxes.players[p][2]??'—'}</b></p>`).join('')}</details>`;
  }).join('')}</div>`:'';
  return offseasonLead(`${season(s)} · Week ${s.through}`,lead,
    `Teams scoring at least the league median of ${fixed(avg)} per game are contenders here. The median core age is ${dec(age)} years. Younger teams below the scoring line are rebuilding. These labels describe today’s roster and scoring, without forecasting playoff odds.`)+
    `<div class="os-panels">${groups}</div><p class="fine">PPG uses official regular-season scores. R1 counts ${s.year+1} firsts. Pick an owner for player ages.</p>`+
    section('Age by position',`office/dynasty/needs/${s.year}/${id}`,'Team needs ›')+
    '<p class="fine">Mean ages include reserves and taxi players with known ages. Core age combines quarterbacks, running backs, receivers and tight ends. Click a position in the selected roster to see each player.</p>'+
    profiles+offseasonGrid(['Owner','Core age','Known ages',...positions],rows.map(t=>tr(offseasonLink(s,'window',t.id),`<b>${dec(t.age)}</b>`,t.count,...t.byPos.map(a=>dec(offseasonMean(a))))));
}
function offseasonPicks(s,id){
  const {years,rounds,picks}=offseasonCapital(s);
  const teams=offseasonOwners(s).map(k=>{
    const list=picks.filter(p=>p.id===k);
    return {k,list,firsts:list.filter(p=>p.r===1).length};
  }).sort((a,b)=>b.firsts-a.firsts||b.list.length-a.list.length);
  const focus=teams.find(t=>t.k===id)||teams[0];
  const token=p=>{
    const caption=`${p.y} R${p.r} · ${name(p.origin)}`;
    const body=`<b style="${offseasonColors(p.origin)}" class="os-ticket">${name(p.origin)}</b>`;
    return p.origin===p.id?body:`<a href="#assets/dynasty/player/pick-${p.y}-${p.r}-${p.origin}" aria-label="Pick history for ${caption}">${body}</a>`;
  };
  return offseasonLead('Draft capital · '+years.join(' / '),`${name(focus.k)} holds ${focus.firsts} first-round pick${focus.firsts===1?'':'s'}`,
    `Each ticket shows the original owner. Select a transferred pick for its history. Each roster gets one pick per round unless the latest ledger shows a transfer. Draft order remains open.`)+
    `<div class="os-panels">${years.map(y=>`<article class="box os-inventory"><h3>${y} · ${focus.list.filter(p=>p.y===y).length} picks</h3>
      ${rounds.map(r=>`<div><b>R${r}</b><span>${focus.list.filter(p=>p.y===y&&p.r===r).map(token).join('')||'—'}</span></div>`).join('')}</article>`).join('')}</div>`+
    section('Future picks by owner',`office/dynasty/picks/${s.year}/${id}`,'Original slots ›')+
    '<p class="fine">One block per pick. Blocks use the original owner’s colors. Select an owner to see each ticket above.</p>'+
    offseasonGrid(['Owner','Firsts','Total',...years.flatMap(y=>rounds.map(r=>`${y} R${r}`))],teams.map(t=>tr(offseasonLink(s,'picks',t.k),`<b>${t.firsts}</b>`,t.list.length,
      ...years.flatMap(y=>rounds.map(r=>{
        const cell=t.list.filter(p=>p.y===y&&p.r===r);
        return cell.length?`<span class="os-blocks">${cell.map(p=>`<i title="${name(p.origin)}" style="${offseasonColors(p.origin)}"></i>`).join('')}${cell.length}</span>`:'—';
      })))));
}
function offseasonRookies(s,id){
  const seasons=offseasonSeasons(s);
  const rows=officeScore(s).adds.filter(a=>a.type==='draft'&&seasons.some(v=>v.year===a.year&&v.rookies.includes(a.pid))).map(a=>{
    const starts=a.starts.filter(r=>r.year===a.year);
    return {...a,n:starts.length,pts:sum(starts,r=>r.points),complete:seasons.find(v=>v.year===a.year).through>=14};
  });
  const ranks=offseasonOwners(s).map(k=>{
    const list=rows.filter(r=>r.owner===k&&r.complete);
    const hits=list.filter(r=>r.n>=7).sort((a,b)=>b.pts-a.pts);
    return {k,hits,n:list.length,rate:list.length?hits.length/list.length:-1};
  }).sort((a,b)=>b.rate-a.rate||b.n-a.n);
  return offseasonLead(`Rookie drafts · ${seasons[0].year}–${s.year}`,'Who drafted a weekly starter?',
    'A hit means at least seven regular-season starts for the original drafter during the player’s rookie year, before his first exit. Only complete 14-week seasons count toward rates. Sleeper’s zero-experience flag includes startup rookies.')+
    section('Hit rate by owner',`office/dynasty/class/${s.year}/${id}`,'Career returns ›')+
    offseasonGrid(['Owner','Hit rate','Hits','Rookies','Highest-scoring hit'],ranks.map(t=>tr(offseasonLink(s,'rookies',t.k),offseasonMeter(t.hits.length,t.n,t.k)+' '+pct(t.hits.length,t.n),t.hits.length,t.n,t.hits.length?offseasonPlayer(s,t.hits[0].pid):'—')))+
    section(id==='all'?'Rookie ledger':name(id)+' · Rookie ledger')+
    offseasonGrid(['Player','Year','Pick','Owner','Starts','Starter pts','Result'],rows.filter(a=>officeMine(id,a)).sort((a,b)=>b.year-a.year||a.pick-b.pick)
      .map(a=>tr(offseasonPlayer(s,a.pid),a.year,a.pick,name(a.owner),a.n,fixed(a.pts),!a.complete?'Pending':a.n>=7?'<b class="green">Hit</b>':'Below 7')));
}
function offseasonEvolution(s,id){
  const seasons=offseasonSeasons(s);
  const history=k=>seasons.map((v,i)=>{
    const roster=v.rosters[k]||[],prev=seasons[i-1]?.rosters[k];
    return {y:v.year,roster,prev,kept:roster.filter(p=>prev?.includes(p)),arrivals:roster.filter(p=>!prev?.includes(p)),gone:(prev||[]).filter(p=>!roster.includes(p))};
  });
  const rows=offseasonOwners(s).map(k=>({k,years:history(k)})).sort((a,b)=>b.years.at(-1).kept.length-a.years.at(-1).kept.length);
  const focus=rows.find(r=>r.k===id)||rows[0];
  const list=(title,players)=>`<div><b>${title} · ${players.length}</b>${players.map(p=>`<p>${offseasonPlayer(s,p)} <small>${esc(boxes.players[p]?.[1])}</small></p>`).join('')}</div>`;
  return offseasonLead('Roster evolution · '+season(s),name(focus.k)+' through the years',
    'Compare successive roster snapshots, including reserve and taxi players. A player on both lists counts as retained, even if he left and returned between snapshots.')+
    `<div class="os-years" style="${offseasonColors(focus.k)}">${[...focus.years].reverse().map((v,i)=>
      `<details class="box"${i===0?' open':''}><summary>${v.y} · ${v.roster.length} players <span>${v.prev?`${v.kept.length} retained · ${v.arrivals.length} in · ${v.gone.length} out`:'First snapshot'}</span></summary>
      <div>${v.prev?list('Retained',v.kept)+list('New',v.arrivals)+list('Departed',v.gone):list('Roster',v.roster)}</div></details>`).join('')}</div>`+
    section('Share of last year’s roster retained',`office/dynasty/tenure/${s.year}/${id}`,'Player tenure ›')+
    (seasons.length<2?empty('A second season is needed to compare rosters.'):offseasonGrid(['Owner',...seasons.slice(1).map(v=>v.year)],rows.map(t=>tr(offseasonLink(s,'evolution',t.k),...t.years.slice(1).map(v=>offseasonMeter(v.kept.length,v.prev?.length,t.k)+' '+pct(v.kept.length,v.prev?.length))))));
}

// Follow player IDs across transactions. Name changes must not break a branch,
// and a later reacquisition must not revive a branch ended by a release.
function offseasonTrades(s){
  const db=assetIndex(s.league),book=officeScore(s);
  const trades=db.trades.filter(t=>t.year<=s.year);
  const packets=new Map(),draft=new Map(),exits=new Map(),held=new Map();
  for(const a of book.adds){
    if(a.year>s.year)continue;
    if(a.type==='draft')draft.set(a.year+'/'+a.pick,a);
    if(a.type!=='trade')continue;
    const key=a.id+'/'+a.owner;
    if(!packets.has(key))packets.set(key,[]);
    packets.get(key).push(a);
  }
  for(const v of offseasonSeasons(s)){
    for(const n of Object.values(v.draft)){
      const a=draft.get(v.year+'/'+n);
      if(a)held.set(a.owner+'/'+a.pid,a);
    }
    for(const m of v.moves){
      for(const pid of m.drops){
        const k=m.owner+'/'+pid;
        if(held.has(k))exits.set(held.get(k),m);
        held.delete(k);
      }
      if(m.type==='trade')for(const a of packets.get(m.id+'/'+m.owner)||[])held.set(a.owner+'/'+a.pid,a);
    }
    for(const [k,a] of held)if(!v.rosters[a.owner]?.includes(a.pid))held.delete(k);
  }
  return {db,trades,draft,packets,exits};
}
function offseasonBranches(s,index,t){
  const {db,trades,draft,packets,exits}=index;
  return Object.keys(t.got).map(k=>{
    const seen=new Set();
    let total=0,n=0;
    const expand=deal=>{
      if(seen.has(deal.id))return '<small>Shared return counted above</small>';
      seen.add(deal.id);
      const got=packets.get(deal.id+'/'+k)||[];
      const picks=deal.got[k].filter(Array.isArray);
      return '<ul>'+got.map(player).join('')+picks.map(p=>pick(p,deal)).join('')+'</ul>';
    };
    const tail=next=>`<small>Traded again · ${day(next.date)} · Entire return</small>${expand(next)}`;
    const player=a=>{
      const starts=a.starts.filter(v=>v.year<=s.year);
      const pts=sum(starts,v=>v.points);
      total+=pts;
      n+=starts.length;
      const exit=exits.get(a),next=exit?.type==='trade'&&trades.find(d=>d.id===exit.id&&d.got[k]);
      return `<li>${offseasonPlayer(s,a.pid)} · <b>${fixed(pts)}</b> pts · ${starts.length} start${starts.length===1?'':'s'}${next?tail(next):exit?'<small>Left · '+day(exit.date)+'</small>':''}</li>`;
    };
    const pick=(p,deal)=>{
      const key=assetKey(p),idx=db.trades.indexOf(deal);
      const move=db.events.get(key)?.find(e=>e.t&&e.index>idx&&e.year<=s.year);
      const result=db.picks.get(s.league+'/'+key);
      let child;
      if(move)child=move.from===k?tail(move.t):'<small>Ownership gap</small>';
      else if(p[0]>s.year)child='<small>Future pick</small>';
      else{
        const add=result&&draft.get(result.year+'/'+result.n);
        child=add?.owner===k?`<small>Drafted #${result.n}</small><ul>${player(add)}</ul>`:'<small>No verified selection for this owner</small>';
      }
      return `<li>${assetLink(p,s.league)}${child}</li>`;
    };
    const html=expand(t);
    return {k,total,n,html};
  });
}
function offseasonDeal(s,index,t){
  if(!t)return empty('No completed trade for this selection.');
  const sides=offseasonBranches(s,index,t);
  return section(day(t.date),`assets/dynasty/tree/${t.id}`,'Full transaction history ›')+
    `<div class="os-panels">${sides.map(a=>`<article class="box os-tree" style="${offseasonColors(a.k)}">
      <h3>${name(a.k)} · ${fixed(a.total)} pts<small>${a.n} start${a.n===1?'':'s'} across all branches</small></h3>${a.html}</article>`).join('')}</div>`;
}
function offseasonTrees(s,id){
  const index=offseasonTrades(s);
  const deals=index.trades.filter(t=>id==='all'||Object.hasOwn(t.got,id)).reverse();
  if(!deals.length)return empty('No completed trades for this selection.');
  const choices=deals.map(t=>[t.id,`${day(t.date)} · ${Object.keys(t.got).map(k=>owners[k].owner).join(' / ')} · ${assetLabel(Object.values(t.got).flat()[0])}`]);
  const first=deals.find(t=>Object.values(t.got).flat().some(x=>Array.isArray(x)&&x[0]<=s.year))||deals[0];
  return offseasonLead('Trade trees · Through '+s.year,'What did each side turn into?',
    'Each player earns regular-season starter points for the recipient until he leaves. Follow picks into players and trades into entire return packages. Extra assets sent can inflate a return, and shared branches count once per side.')+
    `<div class="os-deals">${choose('Trade','os-trade',choices,first.id)}</div><div id="os-returns" aria-live="polite">${offseasonDeal(s,index,first)}</div>`;
}

// Count one regular-season score per player and week, across every roster.
// A missing player-week stays missing, including for an entirely absent pick.
function offseasonBoardRows(s){
  const byPick=new Map(Object.entries(s.draft).map(([pid,n])=>[n,pid]));
  const stats=new Map();
  for(const week of boxSeason(s.league,s.year).weeks.slice(0,s.through)){
    const seen=new Set();
    for(const roster of Object.values(week))for(const [pid,x] of roster){
      if(seen.has(pid)||!Number.isFinite(x)||pid==='0')continue;
      seen.add(pid);
      const row=stats.get(pid)||{n:0,cents:0};
      row.n++;
      row.cents+=Math.round(100*x);
      stats.set(pid,row);
    }
  }
  return offseasonSnap(s).draft.map(([pick,round,owner,player,pos])=>{
    const pid=byPick.get(pick),score=stats.get(pid);
    return {pick,round,owner,player,pos,pid,n:score?.n||0,pts:score?score.cents/100:null};
  }).sort((a,b)=>a.pick-b.pick);
}
function offseasonDraftLabel(s,p){
  return p.pid?offseasonPlayer(s,p.pid):esc(p.player);
}
function offseasonPoints(p){return p.n?fixed(p.pts):'—';}
function offseasonRounds(rows){
  return [...new Set(rows.map(r=>r.round))].sort((a,b)=>a-b);
}
function offseasonRoundLeaders(s,rows){
  const best=(r,fn)=>{
    const n=fn(...r.map(v=>v.pts));
    return r.filter(v=>v.pts===n).map(p=>`${offseasonDraftLabel(s,p)} · ${fixed(p.pts)}<small>#${p.pick} · ${name(p.owner)} · ${p.n} wk</small>`).join('')||'—';
  };
  return section('Best and worst picks by round',`assets/redraft/grades/${s.year}`,'Position-adjusted grades ›')+
    '<p class="fine">Highest and lowest league-wide totals among picks with recorded scores, including ties. Partial coverage can lower a total.</p>'+
    offseasonGrid(['Round','Best','Worst','Scored'],offseasonRounds(rows).map(r=>{
      const group=rows.filter(v=>v.round===r),scored=group.filter(v=>v.n);
      return tr(r,best(scored,Math.max),best(scored,Math.min),scored.length+'/'+group.length);
    }));
}
function offseasonBoard(s,id){
  const rows=offseasonBoardRows(s),rounds=offseasonRounds(rows),positions=[...new Set(rows.map(p=>p.pos))];
  if(!rows.length)return empty('No draft selections recorded.');
  const order=[...new Set(rows.map(p=>p.owner))].filter(k=>id==='all'||id===k);
  const cell=p=>`<a data-os-pos="${esc(p.pos)}" href="#players/redraft/${encodeURIComponent(p.pid)}">
    <small>#${p.pick} · ${esc(p.pos)}</small><b>${esc(p.player)}</b><span>${offseasonPoints(p)} pts · ${p.n} wk</span></a>`;
  return offseasonLead(`${season(s)} · ${rows.length} picks`,'The draft, pick by pick',
    'Select a player to open the game log. Points follow the player across all regular-season rosters, including the bench. Missing weeks can lower totals. A dash means no recorded score.')+
    `<div class="os-tools">${choose('Round','os-round',[['all','All rounds'],...rounds.map(r=>[r,'Round '+r])],'all')}
    ${choose('Position','os-position',[['all','All positions'],...positions.map(p=>[p,p])],'all')}
    <label>Player<input id="os-search" type="search" autocomplete="off" placeholder="Find a pick"></label>
    <span id="os-results" role="status">${rows.filter(p=>officeMine(id,p)).length} picks</span></div>
    <div class="box os-grid os-draft" id="os-board">${table(['Rd',...order.map(k=>offseasonLink(s,'board',k))],rounds.map(r=>{
      const group=rows.filter(p=>p.round===r);
      return tr(r,...order.map(k=>group.filter(p=>p.owner===k).map(cell).join('')||'—')).replace('<tr>',`<tr data-os-round="${r}">`);
    }))}</div>`+offseasonRoundLeaders(s,rows);
}
function offseasonRedistribute(rows){
  const queues=new Map();
  for(const p of rows)if(p.n){
    if(!queues.has(p.pos))queues.set(p.pos,[]);
    queues.get(p.pos).push(p);
  }
  for(const list of queues.values())list.sort((a,b)=>b.pts-a.pts||a.pick-b.pick);
  return rows.map(p=>{
    const next=p.n?queues.get(p.pos).shift():p;
    return {p,next,delta:p.n?Math.round(100*(next.pts-p.pts))/100:null};
  });
}
function offseasonAlternatives(rows,p){
  return rows.filter(r=>r.pick>p.pick&&r.pos===p.pos&&r.n).sort((a,b)=>b.pts-a.pts||a.pick-b.pick);
}
function offseasonPickOption(p){
  return [p.pick,`#${p.pick} · ${p.player} · ${p.pos} · ${fixed(p.pts)} pts`];
}
function offseasonSwapResult(s,p,q){
  return `<b>${signed((Math.round(q.pts*100)-Math.round(p.pts*100))/100)} pts</b> for ${name(p.owner)} with ${offseasonDraftLabel(s,q)} (${q.n} wk) in place of ${offseasonDraftLabel(s,p)} (${p.n} wk).`;
}
function offseasonSwap(s,id,rows){
  const eligible=rows.filter(p=>officeMine(id,p)&&p.n&&offseasonAlternatives(rows,p).length);
  if(!eligible.length)return '';
  const p=eligible[0],later=offseasonAlternatives(rows,p);
  return `<section class="box os-swap"><h3>Change one pick</h3>
    <p class="fine">Try a player still available at the same position on the original board. This compares two scored picks independently of the full redraft below.</p>
    <div class="os-tools">${choose('Original pick','os-from',eligible.map(offseasonPickOption),p.pick)}
    ${choose('Take instead','os-to',later.map(offseasonPickOption),later[0].pick)}</div>
    <p id="os-change" aria-live="polite">${offseasonSwapResult(s,p,later[0])}</p></section>`;
}
function offseasonWhatIf(s,id){
  const replay=offseasonRedistribute(offseasonBoardRows(s));
  const teams=offseasonOwners(s).map(k=>{
    const rows=replay.filter(r=>r.p.owner===k&&r.p.n);
    const actual=sum(rows,r=>r.p.pts),change=sum(rows,r=>r.delta);
    return {k,actual,n:rows.length,change};
  }).sort((a,b)=>b.change-a.change);
  const list=replay.filter(r=>officeMine(id,r.p));
  const biggest=list.filter(r=>r.p.n).sort((a,b)=>b.delta-a.delta)[0];
  if(!biggest)return empty('No picks with recorded scores.');
  return offseasonLead(`${season(s)} · Same positions, hindsight order`,
    biggest.delta>0?`#${biggest.p.pick} · ${name(biggest.p.owner)} gains ${fixed(biggest.delta)} points`:'Every scored pick holds its value',
    (biggest.delta>0?`${esc(biggest.next.player)} replaces ${esc(biggest.p.player)}. `:'')+
    'Each pick keeps its position and takes the highest-scoring remaining draftee there. Earlier picks win ties. Players without recorded scores stay put. Totals include recorded bench weeks and exclude playoffs. They measure draft production, without simulating lineups or wins.')+
    offseasonSwap(s,id,replay.map(r=>r.p))+
    section('How each draft changes',`offseason/redraft/board/${s.year}/${id}`,'Actual board ›')+
    offseasonGrid(['Owner','Scored picks','Actual','Redraft','Change'],teams.map(t=>tr(offseasonLink(s,'whatif',t.k),t.n,t.n?fixed(t.actual):'—',t.n?fixed(t.actual+t.change):'—',t.n?'<b>'+signed(t.change)+'</b>':'—')))+
    section('Pick by pick')+
    offseasonGrid(['Pick','Owner','Actual','Pts','Redraft','Pts','Change'],list.map(({p,next,delta})=>tr(`#${p.pick} · ${esc(p.pos)}`,name(p.owner),offseasonDraftLabel(s,p),offseasonPoints(p),
      offseasonDraftLabel(s,next)+'<small>Originally #'+next.pick+'</small>',offseasonPoints(next),delta===null?'—':signed(delta))));
}
function offseasonTendencies(s,id){
  const seasons=offseasonSeasons(s);
  const rows=seasons.flatMap(v=>offseasonSnap(v).draft.map(([,round,owner,,pos])=>({round,owner,pos})));
  const rounds=offseasonRounds(rows),positions=[...new Set(rows.map(r=>r.pos))];
  const keys=offseasonOwners(s).filter(k=>k===id||id==='all');
  const chip=(pos,n)=>`<span class="os-pos" data-pos="${esc(pos)}">${esc(pos)} × ${n}</span>`;
  const counts=list=>positions.map(pos=>({pos,n:list.filter(p=>p.pos===pos).length}));
  return offseasonLead(`Redraft · ${seasons[0].year}–${s.year}`,'Who keeps drafting the same way?',
    'Each cell counts the positions an owner took in that round across the selected seasons. Read down a column to follow one owner. Select a name to isolate their picks.')+
    section('Position by round',`offseason/redraft/board/${s.year}/${id}`,'Draft board ›')+
    offseasonGrid(['Round',...keys.map(k=>offseasonLink(s,'tendencies',k))],rounds.map(r=>tr(r,...keys.map(k=>
      counts(rows.filter(p=>p.owner===k&&p.round===r)).filter(t=>t.n).sort((a,b)=>b.n-a.n).map(t=>chip(t.pos,t.n)).join('')||'—'))))+
    section('Position totals')+offseasonGrid(['Owner',...positions.map(esc)],keys.map(k=>{
      const group=rows.filter(r=>r.owner===k);
      return tr(offseasonLink(s,'tendencies',k),...counts(group).map(t=>`<b>${t.n}</b> · ${pct(t.n,group.length)}`));
    }));
}
function offseasonWireRows(s){
  const adds=offseasonSeasons(s).flatMap(v=>officeScore(v).adds.filter(a=>officeWireType(a.type)&&a.year===v.year&&a.week<=v.through))
    .sort((a,b)=>b.points-a.points||a.date.localeCompare(b.date));
  const teams=offseasonOwners(s).map(k=>{
    const mine=adds.filter(a=>a.owner===k),paid=mine.filter(a=>a.bid>0);
    const spent=sum(paid,a=>a.bid),points=sum(paid,a=>a.points);
    return {k,points,spent,n:paid.length,unknown:mine.filter(a=>a.bid==null).length,free:sum(mine.filter(a=>a.bid===0),a=>a.points),rate:spent?points/spent:null};
  }).sort((a,b)=>(b.rate??-Infinity)-(a.rate??-Infinity)||b.spent-a.spent);
  return {adds,teams};
}
function offseasonWire(s,id){
  const {adds,teams}=offseasonWireRows(s);
  const list=adds.filter(a=>officeMine(id,a));
  const types=[['waiver','Waiver claims'],['free_agent','Free agents']];
  const paidYears=[...new Set(adds.filter(a=>a.bid>0).map(a=>a.year))].sort();
  const top=list.find(a=>a.type==='waiver'&&a.starts.length);
  return offseasonLead(`Pickup archive · ${offseasonSeasons(s)[0].year}–${s.year}`,
    top?`${esc(playerName(top.pid))} earned ${fixed(top.points)} for ${name(top.owner)}`:'Waiver wire returns',
    (top?`Top waiver claim · ${day(top.date)} · ${top.starts.length} start${top.starts.length===1?'':'s'}. `:'')+
    'Only regular-season starts before a player leaves count. Reclaiming a player starts a new entry.')+
    section('FAAB efficiency rankings',`office/redraft/wire/${s.year}/${id}`,'Single-season ledger ›')+
    `<p class="fine">${paidYears.length?'Positive bids on file for '+paidYears.join(', ')+'.':'No positive bids on file.'} Points per dollar divides starter points from paid pickups by their winning bids, including claims with no starts. Unknown bids and free pickups are separate.</p>`+
    offseasonGrid(['Owner','Pts / $','Paid adds','Spent','Paid points','$0 points','Unknown bids'],teams.map(t=>tr(
      (t.spent?'#'+(1+teams.filter(r=>r.rate!==null&&r.rate>t.rate).length)+' ':'')+offseasonLink(s,'wire',t.k),t.spent?'<b>'+fixed(t.rate)+'</b>':'—',t.n,t.spent?officeCash(t.spent):'—',t.spent?fixed(t.points):'—',fixed(t.free),t.unknown)))+
    types.map(([type,label])=>{
      const group=list.filter(a=>a.type===type&&a.starts.length);
      return section(label+' · All-time leaders')+'<p class="fine">Top 25 by starter points through '+s.year+', including ties at the cutoff.</p>'+
        offseasonGrid(['Player','Owner','Added','Cost','Starts','Starter pts'],group.filter((a,i)=>i<25||a.points===group[24].points)
          .map(a=>tr(offseasonPlayer(s,a.pid),name(a.owner),day(a.date),officeCash(a.bid),a.starts.length,'<b>'+fixed(a.points)+'</b>')));
    }).join('');
}

function offseasonView(f,mode,y,id){
  const league=f==='redraft'?'redraft':'dynasty';
  const menu=offseasonMenus[league];
  if(!Object.hasOwn(menu,mode))mode=Object.keys(menu)[0];
  const head=title('Team building · '+labels[league],'Offseason HQ',league==='dynasty'?
    'Compare rosters, trace the picks and follow each trade through its next chapter.':
    'Revisit every draft, rerun it with the scores in hand and see whose waiver bids paid off.');
  const live=['window','grades','mock','picks'].includes(mode);
  const years=(office?.seasons||[]).filter(s=>s.league===league&&offseasonSnap(s)&&boxSeason(league,s.year)).map(s=>s.year).sort((a,b)=>b-a);
  const s=officeData(league,!live&&years.includes(Number(y))?Number(y):years[0]);
  if(!s||!years.length)return head+empty('Roster records or box scores are unavailable.');
  const keys=offseasonOwners(s);
  if(!keys.includes(id))id='all';
  const route='offseason/'+league+'/'+mode;
  const tabsHtml=tabs(league,formats,k=>'offseason/'+k+'/'+(k===league||mode==='mock'?mode:Object.keys(offseasonMenus[k])[0])+'/'+s.year+'/'+id);
  const links=Object.entries(menu).map(([key,label])=>`<a href="#offseason/${league}/${key}/${s.year}/${id}"${key===mode?' aria-current="page"':''}>${label}</a>`).join('');
  const render={window:offseasonWindow,mock:(s,id)=>mockView(s,id),grades:(s,id)=>dynastyView(s,id),picks:offseasonPicks,rookies:offseasonRookies,trees:offseasonTrees,evolution:offseasonEvolution,board:offseasonBoard,whatif:offseasonWhatIf,tendencies:offseasonTendencies,wire:offseasonWire};
  return head+`<div id="os-page" data-route="${route}" data-year="${s.year}">${tabsHtml}<div class="os-menu">${links}
      <select aria-label="Offseason page" id="os-mobile">${Object.entries(menu).map(([key,label])=>`<option value="${key}"${mode===key?' selected':''}>${label}</option>`).join('')}</select></div>
    <div class="os-tools">${live?'':choose(['board','whatif'].includes(mode)?'Season':'Through season','os-year',years.map(y=>[y,y]),s.year)}
      ${choose(mode==='mock'?'Your seat':'Owner','os-owner',[['all',mode==='mock'?'Spectate':'All owners'],...keys.map(k=>[k,owners[k].owner])],id)}</div>${render[mode](s,id)}</div>`;
}
function bindOffseason(){
  const page=$('os-page'),who=$('os-owner'),when=$('os-year');
  if(!page?.dataset||!who)return;
  const select=$('os-mobile');
  if(select)select.onchange=()=>{location.hash=page.dataset.route.split('/').slice(0,2).join('/')+'/'+select.value+'/'+page.dataset.year+'/'+who.value;};
  if($('mock'))bindMock(officeData($('mock').dataset.league,page.dataset.year));
  const change=()=>{location.hash=page.dataset.route+'/'+encodeURIComponent(when?.value||page.dataset.year)+'/'+encodeURIComponent(who.value);};
  who.onchange=change;
  if(when)when.onchange=change;
  const from=$('os-from'),to=$('os-to'),delta=$('os-change');
  if(from&&to&&delta){
    const s=officeData('redraft',page.dataset.year);
    if(s){
      const rows=offseasonBoardRows(s);
      const refresh=reset=>{
        const p=rows.find(t=>t.pick===Number(from.value)&&t.n);
        if(!p)return;
        const later=offseasonAlternatives(rows,p);
        if(reset)to.innerHTML=later.map(r=>`<option value="${r.pick}">${esc(offseasonPickOption(r)[1])}</option>`).join('');
        const q=reset?later[0]:later.find(t=>t.pick===Number(to.value));
        delta.innerHTML=q?offseasonSwapResult(s,p,q):'No later pick at this position.';
      };
      from.onchange=()=>refresh(true);
      to.onchange=()=>refresh(false);
    }
  }
  const trade=$('os-trade'),returns=$('os-returns');
  if(trade&&returns)trade.onchange=()=>{
    const s=officeData('dynasty',page.dataset.year);
    if(!s)return;
    const index=offseasonTrades(s);
    returns.innerHTML=offseasonDeal(s,index,index.trades.find(t=>t.id===trade.value));
  };
  const board=$('os-board'),search=$('os-search'),pos=$('os-position'),round=$('os-round'),status=$('os-results');
  if(!board?.querySelectorAll||!search||!pos||!round)return;
  const apply=()=>{
    const term=search.value.trim().toLowerCase();
    let n=0;
    for(const row of board.querySelectorAll('tbody tr')){
      let matches=0;
      for(const a of row.querySelectorAll('[data-os-pos]')){
        a.hidden=(round.value!=='all'&&row.dataset.osRound!==round.value)||(pos.value!=='all'&&a.dataset.osPos!==pos.value)||!a.textContent.toLowerCase().includes(term);
        if(!a.hidden)matches++;
      }
      row.hidden=!matches;
      n+=matches;
    }
    if(status)status.textContent=n+' pick'+(n===1?'':'s');
  };
  search.oninput=pos.onchange=round.onchange=apply;
}
