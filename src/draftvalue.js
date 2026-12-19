'use strict';

// All weekly calculations use integer hundredths. Compare with actual starters
// at the football position, including players in flex and superflex slots.
function draftMedian(values){
  const sorted=values.slice().sort((a,b)=>a-b);
  const mid=Math.floor(sorted.length/2);
  return !sorted.length?null:sorted.length%2?sorted[mid]:Math.round((sorted[mid-1]+sorted[mid])/2);
}

function draftWeek(rosters,slots,positions){
  const groups=new Map(),scores=new Map();
  for(const [id,roster] of Object.entries(rosters)){
    if(roster.length<slots)return null;
    for(const [index,[pid,pts]] of roster.entries()){
      if(pid==='0')continue;
      const pos=positions.get(pid),start=index<slots;
      if(!pos||!Number.isFinite(pts)||scores.has(pid))return null;
      const points=Math.round(pts*100);
      scores.set(pid,{id,points,start,pos});
      if(start){
        if(!groups.has(pos))groups.set(pos,[]);
        groups.get(pos).push(points);
      }
    }
  }
  const medians=new Map([...groups].map(([pos,list])=>[pos,draftMedian(list)]));
  for(const row of scores.values()){
    row.median=medians.get(row.pos);
    if(row.median==null)continue;
    row.value=Math.max(0,row.points-row.median);
  }
  return scores;
}

// A player may change hands or names. Join their draft slot to their ID
// once, then look up that ID across the relevant league's roster history.
function draftLedger(s,end){
  const byPlayer=new Map();
  let weeks=0;
  for(let y=s.year;y<=end;y++){
    const season=snapshots.find(a=>a.league===s.league&&a.year===y);
    const box=boxSeason(s.league,y);
    const ledger=office.seasons.find(a=>a.league===s.league&&a.year===y);
    if(!season||!box?.slots?.length||!ledger||ledger.through!==season.through)return null;
    const positions=new Map(Object.entries(boxes.players).map(([pid,p])=>[pid,p[1]]));
    const draftPos=new Map(season.draft.map(p=>[p[0],p[4]]));
    for(const [pid,n] of Object.entries(ledger.draft))if(draftPos.get(n))positions.set(pid,draftPos.get(n));
    for(let week=1;week<=season.through;week++){
      const rosters=box.weeks[week-1];
      const ids=season.games.filter(g=>g[0]===week).flatMap(g=>g.slice(1,3));
      if(!rosters||!ids.length||ids.length!==Object.keys(rosters).length||!ids.every(id=>rosters[id]))return null;
      const rows=draftWeek(rosters,box.slots.length,positions);
      if(!rows)return null;
      for(const [pid,row] of rows){
        if(!byPlayer.has(pid))byPlayer.set(pid,[]);
        byPlayer.get(pid).push({...row,year:y,week});
      }
      weeks++;
    }
  }
  return {byPlayer,weeks};
}

function draftMark(z){
  if(!Number.isFinite(z))return '—';
  return z>=1?'A':z>=1/3?'B':z<=-1?'F':z<=-1/3?'D':'C';
}

// An absolute difference avoids dividing by a tiny peer average. Round the benchmark
// to cents before subtraction so the displayed totals reconcile.
// The scale is shared across the whole draft so a quiet group can't inflate a grade.
function draftBenchmarks(picks){
  const eligible=picks.filter(p=>!p.issue);
  const mean=sum(eligible,p=>p.value)/(eligible.length||1);
  const spread=Math.sqrt(sum(eligible,p=>(p.value-mean)**2)/(eligible.length||1));
  const rows=picks.map(p=>{
    const peers=eligible.filter(a=>a.pick!==p.pick).sort((a,b)=>
      Math.abs(a.pick-p.pick)-Math.abs(b.pick-p.pick)||a.pick-b.pick).slice(0,12);
    const issue=p.issue||(peers.length<12?'Fewer than 12 comparisons':!spread?'No variation in this draft':'');
    const expected=issue?null:Math.round(sum(peers,v=>v.value)/peers.length);
    const delta=issue?null:p.value-expected;
    const score=issue?null:delta/spread;
    return {...p,peers,expected,delta,score,issue,grade:draftMark(score)};
  });
  const classes=[...new Set(rows.map(p=>p.owner))].map(id=>{
    const list=rows.filter(p=>p.owner===id);
    const graded=list.filter(p=>p.delta!==null);
    const n=graded.length,delta=n?sum(graded,p=>p.delta):null;
    const score=n?delta/(spread*Math.sqrt(n)):null;
    return {id,n,total:list.length,delta,score,grade:draftMark(score)};
  }).sort((a,b)=>Number(!!b.n)-Number(!!a.n)||b.score-a.score||a.id.localeCompare(b.id));
  return {rows,classes,spread};
}

function draftReport(s,scope='career'){
  const end=s.league==='dynasty'&&scope==='career'?year:s.year;
  const ledger=draftLedger(s,end);
  if(!ledger)return null;
  const picks=office.seasons.find(a=>a.year===s.year&&a.league===s.league).draft;
  const byPick=new Map();
  for(const [pid,n] of Object.entries(picks))byPick.set(n,byPick.has(n)?null:pid);
  const rows=s.draft.map(([pick,round,owner,player,pos,origin])=>{
    const pid=byPick.get(pick);
    const log=ledger.byPlayer.get(pid)||[];
    const issue=!pid?'Unverified selection':log.length<4?'Fewer than 4 rostered weeks':
      log.some(v=>v.value==null)?'Missing positional comparison':'';
    const value=issue?null:sum(log,v=>v.value);
    const starts=log.filter(v=>v.start);
    return {pick,round,owner,player,pos,origin,pid,log,issue,value,starts:starts.length,
      own:starts.filter(v=>v.id===owner).length,hits:log.filter(v=>v.value>0).length};
  });
  return {...draftBenchmarks(rows),end,weeks:ledger.weeks,byPlayer:ledger.byPlayer};
}

const dvPts=c=>c==null?'—':fixed(Math.round(c)/100);
const dvChange=c=>c==null?'—':signed(Math.sign(c)*Math.round(Math.abs(c))/100);
const dvBadge=g=>`<b class="ax-grade ax-${g}">${g}</b>`;
const dvPath=(s,id,scope,pick)=>`assets/${s.league}/grades/${s.year}/${id}/${scope}${pick?'/'+pick:''}`;

function draftRules(){
  return `<details class="box ax-method"><summary>How grades work</summary>
    <p><b>Start with the weekly box scores.</b> An 18-point receiver earns 7 points of value if the median starting receiver in this league scored 11. Scores at or below the median earn no extra points. Flex starters count at their positions.</p>
    <p><b>Grade the selection.</b> Count regular-season performances on any roster in this league, including the bench and weeks after a trade. Starts for the drafting owner appear separately. Dynasty follows each pick through the latest saved season. Redraft stops at season end.</p>
    <p><b>Account for pick cost.</b> Subtract the average value of the 12 nearest eligible picks in the same draft, across positions. Skip the pick itself. Earlier selections break distance ties. We round averages to two decimal places before subtraction. The best player taken in the next 12 slots is shown for hindsight only.</p>
    <p><b>Read the letter.</b> C is close to the benchmark. B and D begin one third of a standard deviation above and below it. A and F begin one full standard deviation away. We use the spread of all eligible pick values in that draft. For an owner, divide the total difference by that spread times the square root of the number of graded picks.</p>
    <p><b>Limits.</b> We need four rostered weeks, 12 comparisons and some variation in scores. Missing weeks contribute no estimate and may understate value. Classes use graded picks only. Grades measure production to date and can change. They exclude trade proceeds and projected future value.</p></details>`;
}

// Rank raw starter points for this season, keeping bench production in the grade only.
function draftForm(s,p,report){
  const current=row=>row.year===report.end&&row.start&&row.pos===p.pos;
  const starts=p.log.filter(current);
  const season=snapshots.find(a=>a.league===s.league&&a.year===report.end);
  if(!starts.length)return `<small class="dv-form">No recorded ${esc(p.pos)} starts in ${report.end} through Week ${season.through}.</small>`;
  const points=sum(starts,r=>r.points);
  let rank=1;
  for(const log of report.byPlayer.values()){
    const other=log.filter(current);
    if(other.length&&sum(other,r=>r.points)>points)rank++;
  }
  return `<div class="dv-form"><b>${report.end} · ${esc(p.pos)}${rank} in league lineups</b>
    <small>${dvPts(points)} pts in ${starts.length} ${starts.length===1?'start':'starts'} · ${dvPts(points/starts.length)} per start</small>
    <small>Ranked by total starter points through Week ${season.through}</small></div>`;
}

const dvSource='<a href="https://statsguyfantasy.com" target="_blank" rel="noopener noreferrer">Data from Stats Guy Fantasy</a>';
const dvMarket=(s,scope)=>s.league==='dynasty'&&scope==='career'&&market?.latest;
const dvPrice=quote=>quote[3].toLocaleString('en-US');
const dvPosition=quote=>esc(quote[0])+quote[1];

function draftMarket(s,p){
  const before=market.drafts[s.year],fall=market.preseason,latest=market.latest;
  const boards=[['Pre-draft',before],['Preseason',fall],['Latest',latest]]
    .filter(([label,board])=>board&&(label!=='Preseason'||(board.asOf>=(before?.asOf||String(s.year))&&board.asOf<latest.asOf)));
  const tiles=boards.map(([label,board])=>{
    const quote=board.players[p.pid];
    return `<div><small>${label}</small><small>${day(board.asOf)}</small>
      ${quote?`<strong>${dvPosition(quote)}</strong><small>#${quote[2]} overall</small><b>${dvPrice(quote)}</b>`:'<b>No quote</b>'}</div>`;
  });
  return `<section class="dv-market"><h4>Superflex trade value</h4>
    <div class="dv-prices">${tiles.join('')}</div>
    <small>${dvSource} · 4-point passing TDs · No TE premium</small>
    <small>Market values are estimates from trades. They don’t affect the production grade.</small></section>`;
}

function draftReceipt(s,p,report,scope,yearOne){
  const next=report.rows.filter(a=>a.pick>p.pick&&a.pick<=p.pick+12&&!a.issue)
    .sort((a,b)=>b.value-a.value||a.pick-b.pick)[0];
  const back=`<div class="dv-links"><a href="#${dvPath(s,p.owner,scope)}">All picks by ${name(p.owner)} ›</a>
    <a href="#${dvPath(s,'all',scope)}">All owners ›</a></div>`;
  const links=`<div class="dv-links">${assetLink(p.player,s.league)}
    ${p.pid?`<a href="#players/${s.league}/${encodeURIComponent(p.pid)}">Player log ›</a>`:''}
    ${p.origin?assetLink([s.year,p.round,p.origin],s.league):''}</div>`;
  const dynasty=s.league==='dynasty',toDate=dynasty&&scope==='career';
  const rookie=dynasty&&office.seasons.find(v=>v.league===s.league&&v.year===s.year)?.rookies?.includes(p.pid);
  const period=rookie?'rookie year':'draft season';
  const label=toDate?`To date ${p.grade}${yearOne?` · ${s.year} ${period} ${yearOne}`:''}`:
    `${s.year} ${period} only${dynasty?` · <a href="#${dvPath(s,p.owner,'career',p.pick)}">See to date ›</a>`:''}`;
  const context=p.pid&&(toDate||!dynasty)?draftForm(s,p,report)+(dvMarket(s,scope)?draftMarket(s,p):''):'';
  const neighbors=[-1,1].map(step=>{
    const v=report.rows.find(v=>v.pick===p.pick+step);
    return v?`<a href="#${dvPath(s,v.owner,scope,v.pick)}">${step<0?'‹ Previous':'Next'} · #${v.pick}${step>0?' ›':''}</a>`:'';
  });
  const nav=`<div role="navigation" class="dv-links dv-neighbors" aria-label="Browse draft picks">${neighbors[0]}<a href="#draft/${s.league}/${s.year}">Draft room</a>${neighbors[1]}</div>`;
  const swaps=toDate&&p.origin?deals.filter(t=>t.league===s.league&&Object.values(t.got).flat().some(v=>
    Array.isArray(v)&&v[0]===s.year&&v[1]===p.round&&v[2]===p.origin)):[];
  const history=swaps.length?`<details><summary>Trades involving this pick · ${swaps.length}</summary>
    ${swaps.map(t=>`<a class="dv-peer" href="#verdicts/dynasty/all/all/${t.id}"><span>${day(t.date)} · ${Object.keys(t.got).map(name).join(' vs. ')}</span><b>Then vs. now ›</b></a>`).join('')}</details>`:'';
  const head=`<div class="dv-title">${dvBadge(p.grade)}<div><h3>${esc(p.player)}</h3>
    <small>#${p.pick} · ${esc(p.pos)} · Drafted by ${name(p.owner)}</small>
    <b class="dv-shift">${label}</b></div></div>`;
  const weekly=p.log.length?`<details><summary>Weekly scores and box scores</summary>
    ${table(['Week','Role','Pts','Median','Value'],p.log.map(g=>tr(
      `<a href="#box/${s.league}/${g.year}/${g.week}/${g.id}">${g.year} W${g.week}</a>`,
      g.start?'Start':'Bench',dvPts(g.points),dvPts(g.median),dvPts(g.value))))}</details>`:'';
  if(p.issue)return back+`<article class="box dv-receipt">${head}<p>Ungraded · ${p.issue} · ${p.log.length} of ${report.weeks} rostered weeks</p>${context}${history}${weekly}${links}</article>${nav}`;
  const log=p.log.filter(r=>r.value>0).sort((a,b)=>b.value-a.value);
  const best=log[0];
  const example=best?`<p>In <a href="#box/${s.league}/${best.year}/${best.week}/${best.id}">${best.year} Week ${best.week}</a>, ${esc(p.player)} scored ${dvPts(best.points)}. The median starting ${esc(best.pos)} scored ${dvPts(best.median)}, so this week added <b>${dvPts(best.value)}</b>.</p>`:
    '<p>No recorded week beat the median starter at this position.</p>';
  const yearly=Array.from({length:report.end-s.year+1},(_,i)=>{
    const year=s.year+i,rows=p.log.filter(g=>g.year===year);
    return tr(year,rows.length,rows.filter(r=>r.start).length,rows.filter(r=>r.value>0).length,rows.length?dvPts(sum(rows,r=>r.value)):'—');
  });
  return back+`<article class="box dv-receipt">${head}
    <div class="dv-math"><div><small>Pts above</small>${dvPts(p.value)}</div><div><small>Nearby avg</small>${dvPts(p.expected)}</div>
      <div><small>Difference</small>${dvChange(p.delta)}</div></div>
    <small>${esc(p.player)} beat the weekly median starting ${esc(p.pos)} in ${p.hits} of ${p.log.length} rostered weeks. Only the points above that mark count toward the comparison with the 12 nearest eligible picks.</small>
    ${context}
    <p>${p.starts} starts across the league · <b>${p.own} for ${name(p.owner)}</b><small>${p.log.length} of ${report.weeks} weeks on a roster</small></p>
    ${table(['Year','Wks','Starts','Above','Value'],yearly)}
    <small>Value adds up the points above the weekly median starter at this position. “Above” counts those weeks, including bench performances.</small>
    ${example}
    ${history}${weekly}
    <details><summary>12 nearby picks · ${dvPts(p.expected)} average</summary>
      ${p.peers.slice().sort((a,b)=>a.pick-b.pick).map(a=>`<a class="dv-peer" href="#${dvPath(s,a.owner,scope,a.pick)}"><span>#${a.pick} · ${esc(a.player)}</span><b>${dvPts(a.value)}</b></a>`).join('')}</details>
    ${next?`<p><b>Best value taken in the next 12 slots</b><br><a href="#${dvPath(s,next.owner,scope,next.pick)}">#${next.pick} · ${esc(next.player)}</a> · ${dvPts(next.value)} pts</p>`:''}
    ${links}</article>${nav}`;
}

function draftValueView(s,id,scope,selected){
  const report=draftReport(s,scope);
  const heading=section(season(s),`draft/${s.league}/${s.year}`,'Draft board ›');
  if(!report)return heading+empty('We need the missing season or roster data before we can grade this class.');
  const {rows,classes,end,spread}=report;
  const first=end>s.year?draftReport(s,'first')?.rows:null;
  const earlier=p=>first?.find(v=>v.pick===p.pick)?.grade;
  const latest=dvMarket(s,scope);
  const prior=p=>earlier(p)?` · ${s.year} grade ${earlier(p)}`:'';
  const quoteLine=p=>{
    if(!latest||!p.pid)return '';
    const q=latest.players[p.pid];
    return `<small class="dv-quote">Market · ${q?`${dvPosition(q)} · ${dvPrice(q)}`:'No quote'}</small>`;
  };
  const summary=`<p class="fine">${end===s.year?'Draft season':s.year+'–'+end} · ${report.weeks} regular-season weeks · ${rows.filter(p=>!p.issue).length}/${rows.length} graded${spread>0?' · A at +'+dvPts(spread)+' pts vs. nearby picks':''}</p>`;
  const focus=rows.find(p=>p.pick===selected&&(id==='all'||p.owner===id));
  if(focus)return draftReceipt(s,focus,report,scope,earlier(focus))+`<div class="dv-foot">${summary}</div>`;
  const list=rows.filter(p=>id==='all'||p.owner===id);
  const credit=latest&&list.length?`<div class="dv-credit"><b>Superflex market · ${day(latest.asOf)}</b>
    <small>${list.filter(p=>latest.players[p.pid]).length}/${list.length} picks priced · ${dvSource}</small></div>`:'';
  const leader=list.filter(p=>!p.issue).sort((a,b)=>b.delta-a.delta||a.pick-b.pick)[0];
  const who=classes.find(o=>o.id===id);
  const spotlight=leader?`<a class="dv-hero" href="#${dvPath(s,leader.owner,scope,leader.pick)}">
    <div>${kicker(id==='all'?'Best return vs. nearby picks':name(id)+' · Best return vs. nearby picks')}
      <h3>#${leader.pick} · ${esc(leader.player)}</h3><span>${name(leader.owner)} · ${leader.hits} weeks above median · ${first?'To date':'Grade'} ${leader.grade}${prior(leader)}</span></div>
    <div><b>${dvChange(leader.delta)}</b><span>See the math ›</span></div></a>`:'';
  const board=classes.map(o=>`<a href="#${dvPath(s,o.id===id?'all':o.id,scope)}"${o.id===id?' aria-current="true"':''}>
    ${dvBadge(o.grade)}<div><b>${name(o.id)}</b><small>${o.n}/${o.total} graded</small></div><b>${dvChange(o.delta)}</b></a>`).join('');
  const cards=list.map(p=>`<a class="dv-pick" href="#${dvPath(s,p.owner,scope,p.pick)}">${dvBadge(p.grade)}
    <div><b>${esc(p.player)}</b><small>#${p.pick} · ${esc(p.pos)} · ${name(p.owner)}</small>
      ${first?`<small>To date ${p.grade}${prior(p)}</small>`:''}
      <small>${p.issue||`${p.hits} above median · ${p.starts} starts`}</small>${quoteLine(p)}</div>
    <div><b>${dvChange(p.delta)}</b><small>${p.log.length}/${report.weeks} wk</small></div></a>`).join('');
  return heading+summary+spotlight+
    `<div class="ax-classes dv-classes${who?' dv-selected':''}">
      <section class="box ax-owners"><h3>Class grades<small>Ranked by grade score · Net points at right</small></h3>${board}</section>
      <section class="box"><h3>${who?`${name(id)} · ${who.grade} <a class="ax-tree-link" href="#${dvPath(s,'all',scope)}">All owners ›</a>`:id==='all'?'All selections':name(id)}</h3>
        ${credit}${cards||empty('No selections by this owner.')}</section></div>`;
}
