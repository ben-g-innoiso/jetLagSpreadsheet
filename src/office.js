'use strict';

// Attribute each start to exactly one acquisition. Keep separate spells even
// when the same manager drops and reclaims a player within the same week.
function officeData(l,y){
  return typeof office!=='undefined'&&office?.seasons?.find(s=>s.league===l&&s.year===Number(y));
}
const officeBooks=new WeakMap();
function officeScore(s,includePostseason=false){
  const cached=officeBooks.get(s);
  if(cached?.boxes===boxes&&cached?.office===office&&cached[+includePostseason])return cached[+includePostseason];
  const years=office.seasons.filter(v=>v.league===s.league&&(s.league==='dynasty'||v.year===s.year)).sort((a,b)=>a.year-b.year);
  const adds=[],starts=[],held=new Map(),drops=[];
  for(const v of years){
    const snap=snapshots.find(a=>a.league===v.league&&a.year===v.year);
    const box=boxSeason(v.league,v.year);
    if(!box||!snap)continue;
    const acquire=(m,pid)=>{
      const add={...m,year:v.year,pid,starts:[],points:0,four:0};
      adds.push(add);
      held.set(m.owner+'/'+pid,add);
    };
    for(const [pid,n] of Object.entries(v.draft)){
      const row=snap.draft.find(d=>d[0]===n);
      if(row)acquire({week:1,owner:row[2],type:'draft',pick:n},pid);
    }
    const byWeek=new Map();
    for(const m of v.moves){
      if(!byWeek.has(m.week))byWeek.set(m.week,[]);
      byWeek.get(m.week).push(m);
    }
    for(let week=1;week<=Math.max(18,...byWeek.keys());week++){
      const departing=new Map();
      for(const m of byWeek.get(week)||[]){
        for(const pid of m.drops){
          const k=m.owner+'/'+pid,prev=held.get(k);
          if(prev)departing.set(k,prev);
          if(m.type==='waiver'||m.type==='free_agent')drops.push({...m,pid,year:v.year,prev});
          held.delete(k);
        }
        for(const pid of m.adds)acquire(m,pid);
      }
      if(week>v.through&&!includePostseason)continue;
      // Late trades can clear after an outgoing player's game. The actual
      // starting owner determines which side receives that week.
      for(const [id,roster] of Object.entries(box.weeks[week-1]||{})){
        for(const [pid,points] of roster.slice(0,box.slots.length)){
          if(pid==='0')continue;
          const k=id+'/'+pid,add=held.get(k)||departing.get(k);
          const row={year:v.year,week,pid,points,owner:id,add};
          starts.push(row);
          if(add){
            add.starts.push({year:v.year,week,points});
            add.points+=points;
            if(v.year===add.year&&week<add.week+4)add.four+=points;
          }
        }
      }
    }
    for(const k of held.keys()){
      const [id,pid]=k.split('/');
      if(!v.rosters[id]?.includes(pid))held.delete(k);
    }
  }
  const result={adds,starts,drops,held};
  const cache=cached?.boxes===boxes&&cached?.office===office?cached:{boxes,office};
  cache[+includePostseason]=result;
  officeBooks.set(s,cache);
  return result;
}
function officeWireType(t){return t==='waiver'||t==='free_agent';}
function officePickups(l,y,w){
  const s=officeData(l,y);
  if(!s||typeof boxSeason!=='function')return [];
  return officeScore(s,Number(w)>s.through).starts.filter(r=>r.year===s.year&&r.week===Number(w)&&r.add?.year===s.year&&officeWireType(r.add.type))
    .map(r=>({owner:r.owner,pid:r.pid,bid:r.add.bid,type:r.add.type,week:r.add.week,date:r.add.date,points:r.points}))
    .sort((a,b)=>b.points-a.points);
}
// Compare against the roster that actually sent this player, including in a
// multi-team trade. A later release or trade ends eligibility.
function officeReturns(l,y,w,book){
  const s=officeData(l,y);
  if(!s||typeof boxSeason!=='function')return [];
  const rows=(book||officeScore(s,Number(w)>s.through)).starts;
  const list=[];
  for(const r of rows){
    if(r.add?.type!=='trade'||(w!=null&&(r.year!==s.year||r.week!==Number(w))))continue;
    const from=officeData(l,r.add.year).moves.find(m=>m.id===r.add.id&&m.drops.includes(r.pid))?.owner;
    const snap=snapshots.find(v=>v.league===l&&v.year===r.year);
    const faced=snap?.games.some(([week,a,b])=>week===r.week&&[a,b].includes(from)&&[a,b].includes(r.owner))||
      postseason?.seasons?.find(v=>v.league===l&&v.year===r.year)?.winners?.some(g=>g.week===r.week&&g.winner&&[g.a,g.b].includes(from)&&[g.a,g.b].includes(r.owner));
    if(!from||from===r.owner||!faced)continue;
    list.push({owner:r.owner,from,pid:r.pid,points:r.points,year:r.year,week:r.week,trade:r.add.id,tradeYear:r.add.year});
  }
  return list.sort((a,b)=>b.points-a.points);
}
function officePlayer(p){
  return '<a class="of-player" href="#players/both/'+encodeURIComponent(p)+'">'+esc(playerName(p))+'</a>';
}
function officeGrid(cols,rows){
  return rows.length?'<div class="box of-table">'+table(cols,rows)+'</div>':empty('No qualifying entries for this selection.');
}
function officeLead(label,headline,body){
  return '<div class="of-lead">'+kicker(label)+'<h2>'+headline+'</h2><p>'+body+'</p></div>';
}
function officeCash(n){return n==null?'Unknown':'$'+n;}
function officeType(t){return ({waiver:'Waiver',free_agent:'Free agent',trade:'Trade',commissioner:'Commissioner',draft:'Draft'})[t]||'Unclear';}
function officeMine(id,r){return id==='all'||r.owner===id;}
function officeLink(s,mode,id,text){
  return '<a href="#office/'+s.league+'/'+mode+'/'+s.year+'/'+id+'">'+text+'</a>';
}
function officePickBoard(s,id){
  const snap=current.seasons.find(a=>a.league===s.league);
  const order=[...snap.standings].sort((a,b)=>b.rank-a.rank);
  const years=[...new Set([s.year+1,...s.picks.map(a=>a[0])])].sort();
  const who=(y,r,k)=>s.picks.find(p=>p[0]===y&&p[1]===r&&p[2]===k)?.[3]||k;
  const counts=order.map(a=>({id:a.id,total:order.filter(b=>who(years[0],1,b.id)===a.id).length})).sort((a,b)=>b.total-a.total);
  const focus=id==='all'?counts[0]:counts.find(t=>t.id===id);
  const origins=order.filter(b=>who(years[0],1,b.id)===focus.id);
  const rounds=Array.from({length:s.rounds},(_,i)=>i+1);
  const cell=(y,r,k)=>{
    const now=who(y,r,k);
    const link='#assets/dynasty/player/pick-'+y+'-'+r+'-'+k;
    return now===k?'<span class="of-own">'+name(now)+'</span>':'<a class="of-held" href="'+link+'" title="Pick history for '+name(k)+'">'+name(now)+' ↗</a>';
  };
  return officeLead('First-round capital · '+years[0],owner(focus.id,'dynasty')+' controls '+focus.total+' first'+(focus.total===1?'':'s'),
    origins.length?'The records to follow belong to '+origins.map(t=>name(t.id)+' ('+wl(t)+')').join(', ')+'.':'The first originally assigned to this team now belongs to '+name(who(years[0],1,id))+'.')+
    years.map((y,i)=>section(y+' rookie picks',i?'':'office/dynasty/class/'+s.year+'/'+id,i?'':'Prior classes ›')+
      '<p class="fine">'+(i?'Listed by original owner. Future draft order is open.':'What if the order were simply the reverse of the regular-season standings? Numbers below use that assumption. Playoff results and league rules may change the actual order.')+
      ' Highlighted owners hold another team’s pick. Select one for its trade history. Untraded picks assume one per round for each original roster.</p>'+
      officeGrid(['Origin',i?'':'Record',...rounds.map(r=>'Round '+r)].filter(Boolean),
        (i?[...order].sort((a,b)=>name(a.id).localeCompare(name(b.id))):order)
          .filter(a=>id==='all'||a.id===id||rounds.some(r=>who(y,r,a.id)===id))
          .map(a=>tr((i?'':'<b class="of-num">'+String(order.indexOf(a)+1).padStart(2,'0')+'</b>')+owner(a.id,'dynasty'),...(i?[]:[wl(a)]),...rounds.map(r=>cell(y,r,a.id)))))).join('')+
      section('Draft capital by owner')+officeGrid(['Owner',...years.map(y=>y+' firsts'),'All picks'],counts.filter(t=>id==='all'||id===t.id).map(t=>tr(officeLink(s,'picks',t.id,name(t.id)),...years.map(y=>order.filter(a=>who(y,1,a.id)===t.id).length),sum(years,y=>sum(rounds,r=>order.filter(a=>who(y,r,a.id)===t.id).length)))));
}
function officeNeeds(s,id,book){
  const stats=current.seasons.find(a=>a.league===s.league).standings;
  const positions=['QB','RB','WR','TE'];
  const rows=stats.map(t=>{
    const roster=s.rosters[t.id].map(p=>boxes.players[p]).filter(p=>positions.includes(p?.[1]));
    const age=roster.map(p=>p[2]).filter(Number.isFinite);
    const points=positions.map(pos=>{
      const group=book.starts.filter(r=>r.year===s.year&&r.owner===t.id&&boxes.players[r.pid]?.[1]===pos);
      return {pos,n:roster.filter(p=>p[1]===pos).length,avg:sum(group,r=>r.points)/(group.length||1)};
    });
    return {id:t.id,record:wl(t),rank:t.rank,points,age:age.length?(sum(age,a=>a)/age.length).toFixed(1):'—',coverage:age.length+'/'+roster.length};
  });
  for(const t of rows)for(const [i,p] of t.points.entries())p.rank=1+rows.filter(r=>r.points[i].avg>p.avg).length;
  return officeLead('Roster outlook · '+s.year,'Where could each team improve?',
    'The top six teams by record and points scored make the contender group. The need shown is the lowest league rank in points per start at QB, RB, WR or TE, with ties going to the smaller position group.')+
    section('Depth chart')+'<p class="fine">Each position shows points per start and current headcount, including reserve and taxi players. Mean ages use available ages at these four positions only.</p>'+
    officeGrid(['Owner','Outlook','Avg age','Need',...positions],rows.filter(t=>id==='all'||t.id===id).map(t=>{
      const need=[...t.points].sort((a,b)=>b.rank-a.rank||a.n-b.n)[0];
      return tr(owner(t.id,s.league)+'<small>'+t.record+'</small>',t.rank<=6?'Contender':'Outside top 6',t.age+'<small>'+t.coverage+' known</small>','<b>'+need.pos+' · #'+need.rank+'</b>',...t.points.map(p=>fixed(p.avg)+'<small>'+p.n+' rostered</small>'));
    }));
}
function officeClass(s,id,book){
  const classes=office.seasons.filter(v=>v.league===s.league).sort((a,b)=>b.year-a.year);
  const group=v=>book.adds.filter(a=>a.year===v.year&&a.type==='draft'&&v.rookies.includes(a.pid)&&officeMine(id,a));
  const rows=group(s).sort((a,b)=>b.points-a.points);
  return section('Rookie classes','assets/dynasty/grades/'+s.year+'/'+id,'Draft grades ›')+
    '<p class="fine">Sleeper listed these picks with zero years of NFL experience on draft day. Totals cover regular-season starts for the original drafter until the player left, across all available seasons. Older classes have had more time to score.</p>'+
    officeGrid(['Draft','Rookies','Starts','Starter points','Top return'],classes.map(v=>{
      const a=group(v).sort((a,b)=>b.points-a.points);
      return tr(officeLink(v,'class',id,v.year),a.length,sum(a,r=>r.starts.length),fixed(sum(a,r=>r.points)),a.length?officePlayer(a[0].pid):'—');
    }))+section(s.year+' rookie board')+
    officeGrid(['Player','Pick','Drafted by','Rookie points','Starts','Through '+year],rows.map(a=>tr(officePlayer(a.pid),'<a href="#assets/dynasty/grades/'+a.year+'/'+a.owner+'/career/'+a.pick+'">#'+a.pick+' ›</a>',owner(a.owner,s.league),fixed(sum(a.starts.filter(v=>v.year===a.year),v=>v.points)),a.starts.length,fixed(a.points))));
}
function officeTenure(s,id,book){
  const list=office.seasons.filter(v=>v.league===s.league).sort((a,b)=>b.year-a.year),rows=[];
  for(const [k,roster] of Object.entries(s.rosters)){
    if(id!=='all'&&id!==k)continue;
    for(const p of roster){
      let since=s.year;
      for(const v of list){
        if(!v.rosters[k]?.includes(p))break;
        since=v.year;
        if(v.moves.some(m=>m.owner===k&&(m.drops.includes(p)||m.adds.includes(p))))break;
      }
      const a=book.held.get(k+'/'+p);
      rows.push({k,p,since,start:a?.starts.length??0,points:a?.points??0});
    }
  }
  return section('Longest-serving players')+
    '<p class="fine">Consecutive season roster snapshots with the same owner, back to 2022. Recorded moves reset the clock. Points and starts cover the latest traceable stint. Earlier ownership may be unknown.</p>'+
    officeGrid(['Player','Owner','Since','Seasons','Starts','Starter points'],rows.sort((a,b)=>a.since-b.since||b.start-a.start).map(r=>tr(officePlayer(r.p),owner(r.k,s.league),r.since,year-r.since+1,r.start,fixed(r.points))));
}
function officeBuild(s,id,book){
  const all=book.starts.filter(r=>r.year===s.year&&officeMine(id,r));
  const rows=Object.keys(s.rosters).filter(k=>id==='all'||k===id).map(k=>{
    const own=all.filter(r=>r.owner===k);
    const bins=['draft','waiver','trade','other'].map(label=>sum(own.filter(r=>{
      const type=r.add?.type;
      return (officeWireType(type)?'waiver':type==='draft'||type==='trade'?type:'other')===label;
    }),r=>r.points));
    const total=sum(bins,n=>n);
    return {k,bins,total,share:total?bins[1]/total:0};
  }).sort((a,b)=>b.share-a.share);
  const best=rows[0],draftees=book.adds.filter(r=>r.type==='draft'&&officeMine(id,r)).sort((a,b)=>b.starts.length-a.starts.length||b.points-a.points);
  const n=draftees[0]?.starts.length,other=rows.some(r=>r.bins[3]!==0);
  return officeLead('Roster construction · '+s.year,owner(best.k,s.league)+' got '+pct(best.bins[1],best.total)+' from pickups',
    fixed(best.bins[1])+' of '+fixed(best.total)+' starter points came from waiver claims or free agents. '+officeLink(s,'wire',best.k,'See the pickups ›'))+
    section('Where the points came from')+
    '<p class="fine">Each start goes to the latest acquisition by that owner. Dropping a draft pick and signing him again moves his later points to pickups. Raw box scores exclude commissioner adjustments.</p>'+
    '<div class="of-legend"><b>Draft</b><b>Pickups</b><b>Trades</b>'+(other?'<b>Other</b>':'')+'</div>'+
    officeGrid(['Owner','Starter mix','Draft','Pickups','Trades',...(other?['Other']:[]),'Total'],rows.map(r=>tr(officeLink(s,'build',r.k,name(r.k)),
      '<div class="of-bar" aria-hidden="true">'+r.bins.map(n=>'<i style="width:'+Math.max(0,100*n/(r.total||1))+'%"></i>').join('')+'</div>',
      ...r.bins.slice(0,other?4:3).map(fixed),'<b>'+fixed(r.total)+'</b>')))+
    section('Most starts by a draft pick','assets/redraft/grades/'+s.year+'/'+id,'All draft grades ›')+
    '<p class="fine">Leaders had '+n+' starts for the manager who drafted them. Ties are ordered by starter points.</p>'+
    officeGrid(['Player','Pick','Owner','Starts','Points'],draftees.slice(0,Math.max(12,draftees.filter(a=>a.starts.length===n).length)).map(r=>tr(officePlayer(r.pid),'<a href="#assets/redraft/grades/'+r.year+'/'+r.owner+'/career/'+r.pick+'">#'+r.pick+' ›</a>',owner(r.owner,s.league),r.starts.length,fixed(r.points))));
}
function officeWire(s,id,book){
  const rows=book.adds.filter(a=>a.year===s.year&&a.week<=s.through&&officeWireType(a.type)&&officeMine(id,a)).map(a=>{
    const thisYear=a.starts.filter(v=>v.year===s.year);
    return {...a,points:sum(thisYear,r=>r.points),n:thisYear.length};
  }).sort((a,b)=>b.four-a.four||b.points-a.points);
  const top=rows[0];
  if(!top)return empty('No completed pickups in this period.');
  const stats=Object.keys(s.rosters).filter(k=>id==='all'||id===k).map(k=>{
    const group=rows.filter(r=>r.owner===k), paid=group.filter(r=>r.bid>0);
    const spent=sum(paid,r=>r.bid),pts=sum(paid,r=>r.points);
    return {k,n:group.length,spent,pts,total:sum(group,r=>r.points),unknown:group.filter(r=>r.bid==null).length};
  }).sort((a,b)=>b.total-a.total);
  const bargains=rows.filter(a=>a.bid>0).sort((a,b)=>b.points/b.bid-a.points/a.bid);
  return officeLead('Best four-week pickup · '+s.year,officePlayer(top.pid)+' scored '+fixed(top.four)+' for '+owner(top.owner,s.league),
    day(top.date)+' · '+officeType(top.type)+' · '+officeCash(top.bid)+' · Weeks '+top.week+'–'+Math.min(s.through,top.week+3)+'.')+
    section('Waiver wire & FAAB')+'<p class="fine">Regular-season production from this year’s pickups, including preseason adds. Points per dollar uses only recorded positive winning bids. A missing bid is unknown. Budget used comes from the roster snapshot and can include later moves.</p>'+
    officeGrid(['Owner','Adds','Points','Paid points','Pts / $','Unknown bids','Budget used'],stats.map(t=>tr(officeLink(s,'wire',t.k,name(t.k)),t.n,fixed(t.total),t.spent?fixed(t.pts):'—',t.spent?fixed(t.pts/t.spent):'—',t.unknown,s.budget?officeCash(s.spent[t.k])+' of $'+s.budget:'—')))+
    (bargains.length?section('Best value per FAAB dollar')+officeGrid(['Player','Owner','Paid','Points','Pts / $'],bargains.slice(0,5).map(r=>tr(officePlayer(r.pid),owner(r.owner,s.league),officeCash(r.bid),fixed(r.points),fixed(r.points/r.bid)))):'')+
    section('Pickup rankings','office/'+s.league+'/moves/'+s.year+'/'+id,'All moves ›')+
    '<p class="fine">The first four calendar weeks start with the acquisition week, or Week 1 for preseason adds. Late additions have shorter windows. Only starts before the player leaves count.</p>'+
    officeGrid(['Player','Added','Owner','Cost','First 4','Starts','Season points'],rows.map(r=>tr(officePlayer(r.pid)+'<small>'+officeType(r.type)+'</small>',day(r.date),owner(r.owner,s.league),officeCash(r.bid),'<b>'+fixed(r.four)+'</b>',r.n,fixed(r.points))));
}
function officeDrops(s,id,book){
  const cuts=book.drops.filter(r=>r.year===s.year&&officeMine(id,r)).map(r=>{
    const before=r.prev?.starts.filter(a=>a.year===s.year&&a.week<=r.week)||[];
    const later=book.starts.filter(a=>a.year===s.year&&a.week>r.week&&a.pid===r.pid&&a.owner!==r.owner);
    return {...r,n:before.length,later:sum(later,a=>a.points)};
  }).filter(r=>r.n);
  const first=cuts[0];
  return (first?officeLead('First former starter cut',owner(first.owner,s.league)+' released '+officePlayer(first.pid),
    day(first.date)+' · Week '+first.week+' · '+first.n+' prior start'+(first.n===1?'':'s')+'.'):'')+
    section('Former starters released')+'<p class="fine">Ordered by completion date. Later points cover starts for other owners in the following weeks of this regular season. A repeated cut can include some of the same later starts.</p>'+
    officeGrid(['Player','Dropped by','Week','Date','Prior starts','Later points'],cuts.map(r=>tr(officePlayer(r.pid),owner(r.owner,s.league),r.week,day(r.date),r.n,fixed(r.later))));
}
function officeUndrafted(s,id,book){
  const pool=new Map();
  for(const r of book.starts){
    if(!officeMine(id,r)||s.draft[r.pid])continue;
    if(!pool.has(r.pid))pool.set(r.pid,{pid:r.pid,pos:boxes.players[r.pid]?.[1],n:0,points:0});
    const p=pool.get(r.pid);
    p.n++;p.points+=r.points;
  }
  const list=[...pool.values()].sort((a,b)=>b.points-a.points),used=new Set();
  const lineup=boxSeason(s.league,s.year).slots.map(slot=>{
    const pick=list.find(p=>!used.has(p.pid)&&(slot===p.pos||(slot==='FLEX'&&['RB','WR','TE'].includes(p.pos))));
    if(pick)used.add(pick.pid);
    return {slot,pick};
  });
  return officeLead('All-undrafted team · '+s.year,fixed(sum(lineup,r=>r.pick?.points||0))+' starter points',
    'A season-long lineup from undrafted players who actually started. Points follow each player across the selected owners. A vacant slot means no eligible starter was found.')+
    section('The starting lineup')+'<p class="fine">Players fill their listed positions first, then the remaining running backs, receivers and tight ends compete for flex spots. Each player appears once.</p>'+
    officeGrid(['Slot','Player','Position','Starts','Points'],lineup.map(({slot,pick:p})=>p?tr(slot,officePlayer(p.pid),p.pos,p.n,fixed(p.points)):tr(slot,'Open','—','—','—')));
}
function officeReview(s,id,book){
  const trades=snapshots.find(a=>a.year===s.year&&a.league===s.league).trades.filter(t=>id==='all'||Object.hasOwn(t.got,id));
  if(!trades.length)return empty('No completed trades for this selection. Choose an earlier season to review past deals.');
  const hit=officeReturns(s.league,s.year,null,book).find(r=>trades.some(t=>t.id===r.trade));
  return (hit?officeLead('Return to sender · Best game against the former owner',
    officePlayer(hit.pid)+' put up '+fixed(hit.points)+' against '+owner(hit.from,s.league),
    owner(hit.owner,s.league)+' started him in <a href="#box/'+s.league+'/'+hit.year+'/'+hit.week+'/'+hit.owner+'">Week '+hit.week+' of '+hit.year+'</a> after <a href="#assets/'+s.league+'/tree/'+hit.trade+'">the '+hit.tradeYear+' trade</a>.'):'')+
    section('Trade regrades','verdicts/'+s.league+'/all/'+id,'Trade records ›')+
    '<p class="fine">Regular-season starter points for each recipient until the next exit. Dynasty returns carry forward across seasons. Picks are tracked separately, with no points credited for a future player or a later trade.</p>'+
    trades.map(t=>{
      const sides=Object.entries(t.got).map(([k,assets])=>{
        const received=book.adds.filter(a=>a.id===t.id&&a.owner===k);
        const picks=assets.filter(Array.isArray).map(p=>{
          const [y,round,origin]=p;
          const result=snapshots.find(v=>v.year===y&&v.league===s.league)?.draft.find(d=>d[1]===round&&d[5]===origin);
          const live=officeData(s.league,year)?.picks.find(v=>v[0]===y&&v[1]===round&&v[2]===origin);
          return '<li><a href="#assets/'+s.league+'/player/pick-'+p.join('-')+'">'+y+' R'+round+' · '+name(origin)+'</a> → '+(result?esc(result[3])+' ('+name(result[2])+')':'Open'+(y>year?' · '+name(live?.[3]||origin):''))+'</li>';
        });
        return {k,pts:sum(received,a=>a.points),received,picks};
      }).sort((a,b)=>b.pts-a.pts);
      return '<article class="box of-review"><div class="of-deal"><b>'+day(t.date)+'</b><a href="#verdicts/'+s.league+'/all/'+id+'/'+t.id+'">'+(s.league==='dynasty'?'Then vs. now':'Trade grade')+' ›</a><a href="#assets/'+s.league+'/tree/'+t.id+'">Trade tree ›</a></div><div class="of-sides">'+sides.map(r=>
        '<div><h3>'+owner(r.k,s.league)+' · '+fixed(r.pts)+'</h3><ul>'+r.received.map(a=>'<li>'+officePlayer(a.pid)+' · '+a.starts.length+' starts · '+fixed(a.points)+'</li>').join('')+'</ul>'+
        (r.picks.length?'<small>Picks received</small><ul>'+r.picks.join('')+'</ul>':'')+'</div>').join('')+'</div></article>';
    }).join('');
}
function officeMoves(s,id){
  const list=s.moves.filter(r=>officeMine(id,r)).reverse();
  return section('Completed moves')+
    '<p class="fine">Denver completion dates. Weeks run Wednesday through Tuesday. Week 1 includes the offseason. Trades appear once per side. Pick details are in the trade tree.</p>'+
    '<div class="of-tools"><label>Find a player or owner<input type="search" id="of-search" autocomplete="off"></label>'+
    choose('Move type','of-type',[['all','All moves'],...['waiver','free_agent','trade','commissioner'].map(t=>[t,officeType(t)])],'all')+
    '<span role="status" id="of-count">'+list.length+' entries</span></div>'+
    '<div id="of-log">'+officeGrid(['Completed','Owner','Move','Added','Dropped / sent','Bid'],list.map(r=>{
      const assets=p=>p.map(officePlayer).join('<br>')||'—';
      return tr(day(r.date)+'<small>Week '+r.week+'</small>',owner(r.owner,s.league),r.type==='trade'?'<a href="#assets/'+s.league+'/tree/'+r.id+'">Trade</a>':officeType(r.type),assets(r.adds),assets(r.drops),r.type==='waiver'?officeCash(r.bid):'—').replace('<tr>','<tr data-kind="'+r.type+'">');
    }))+'</div>';
}
function officeView(f,mode,y,id){
  const intro=title('Transactions & team building','Front office','Follow future picks, revisit trades and see how roster moves changed the scoring.');
  if(typeof office==='undefined'||!office?.seasons?.length||typeof boxSeason!=='function')return intro+empty('Roster snapshots are unavailable.');
  const l=f==='redraft'?'redraft':'dynasty';
  const choices=l==='dynasty'?{picks:'Pick tracker',needs:'Team needs',class:'Rookie classes',tenure:'Tenure'}:{build:'Roster build',drops:'Drops',undrafted:'Undrafted team'};
  Object.assign(choices,{wire:'Pickups & FAAB',review:'Trade regrades',moves:'Move log'});
  if(!Object.hasOwn(choices,mode))mode=Object.keys(choices)[0];
  const live=['picks','needs','tenure'].includes(mode);
  const years=office.seasons.filter(s=>s.league===l).map(s=>s.year).sort((a,b)=>b-a);
  const s=officeData(l,!live&&years.includes(Number(y))?Number(y):years[0]);
  if(!s||!boxSeason(l,s.year))return intro+empty('Box scores are unavailable.');
  const keys=Object.keys(s.rosters).sort((a,b)=>name(a).localeCompare(name(b)));
  if(!keys.includes(id))id='all';
  const both=['wire','review','moves'].includes(mode);
  const header=tabs(l,formats,k=>'office/'+k+'/'+(both?mode:k==='dynasty'?'picks':'build')+'/'+s.year+'/'+id)+
    '<div class="of-menu">'+Object.entries(choices).map(([k,v])=>'<a href="#office/'+l+'/'+k+'/'+s.year+'/'+id+'"'+(k===mode?' aria-current="page"':'')+'>'+v+'</a>').join('')+'</div>'+
    '<div class="of-tools">'+(live?'':choose('Season','of-year',years.map(v=>[v,v]),s.year))+
    choose('Owner','of-owner',[['all','All owners'],...keys.map(k=>[k,owners[k].owner])],id)+'</div>';
  const render={picks:officePickBoard,needs:officeNeeds,class:officeClass,tenure:officeTenure,build:officeBuild,wire:officeWire,review:officeReview,moves:officeMoves,drops:officeDrops,undrafted:officeUndrafted};
  return intro+'<div class="jumpLinks"><a href="#offseason/dynasty/window">Dynasty outlook</a><a href="#offseason/redraft/board">Redraft board</a><a href="#charts/'+l+'/activity/'+s.year+'">Activity charts</a></div><div id="of-page" data-route="office/'+l+'/'+mode+'" data-season="'+s.year+'">'+header+render[mode](s,id,['moves','picks'].includes(mode)?null:officeScore(s))+'</div>';
}
function bindOffice(){
  const page=$('of-page'),who=$('of-owner'),when=$('of-year');
  if(!page?.dataset||!who)return;
  const route=()=>{location.hash=page.dataset.route+'/'+(when?.value||page.dataset.season)+'/'+encodeURIComponent(who.value);};
  who.onchange=route;
  if(when)when.onchange=route;
  const query=$('of-search'),type=$('of-type'),log=$('of-log');
  if(!query||!type||!log?.querySelectorAll)return;
  const apply=()=>{
    const term=query.value.toLowerCase().trim();
    let count=0;
    for(const row of log.querySelectorAll('tbody tr')){
      row.hidden=(type.value!=='all'&&row.dataset.kind!==type.value)||!row.textContent.toLowerCase().includes(term);
      if(!row.hidden)count++;
    }
    if($('of-count'))$('of-count').textContent=count+' entries';
  };
  query.oninput=type.onchange=apply;
}
