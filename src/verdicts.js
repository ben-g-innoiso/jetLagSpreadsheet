'use strict';

// Compare the original packages in hindsight. Follow the assets, not the
// proceeds from selling them again. Each deal is a separate comparison.
function tradeSources(){
  const picks=assetIndex('both').picks;
  const seasons=new Map(),books=new Map();
  for(const s of snapshots){
    const moves=officeData(s.league,s.year),box=boxSeason(s.league,s.year);
    const complete=moves&&s.through===moves.through&&box?.slots.length&&s.through>0&&
      Array.from({length:s.through},(_,i)=>{
        const week=box.weeks[i];
        const ids=s.games.filter(g=>g[0]===i+1).flatMap(g=>g.slice(1,3));
        return ids.length>0&&ids.every(id=>week?.[id]?.length>=box.slots.length&&
          week[id].slice(0,box.slots.length).every(([pid,pts])=>pid&&Number.isFinite(pts)));
      }).every(Boolean);
    seasons.set(s.league+'/'+s.year,{ledger:moves,complete,through:s.through});
  }
  function startsFor(t){
    const key=t.league==='dynasty'?'dynasty':'redraft/'+t.year;
    if(!books.has(key)){
      const byPlayer=new Map();
      for(const r of officeScore(officeData(t.league,t.year)).starts){
        if(!byPlayer.has(r.pid))byPlayer.set(r.pid,[]);
        byPlayer.get(r.pid).push(r);
      }
      books.set(key,byPlayer);
    }
    return books.get(key);
  }
  return {picks,seasons,startsFor};
}

function gradeTrade(t,db){
  const ids=Object.keys(t.got),end=t.league==='dynasty'?year:t.year;
  const source=y=>db.seasons.get(t.league+'/'+y);
  const open=reason=>({t,reason,sides:ids.map(id=>({id,items:t.got[id].map(v=>({v}))}))});
  if(ids.length!==2)return open('Multi-team deal');
  for(let y=t.year;y<=end;y++)if(!source(y)?.complete)return open('Missing season or lineup data');
  const transactions=source(t.year).ledger.moves;
  const moves=transactions.filter(m=>m.type==='trade'&&m.id===t.id);
  const week=moves[0]?.week;
  if(moves.length!==2||!Number.isInteger(week)||week<1||!ids.every(id=>{
    const row=moves.find(m=>m.owner===id);
    return row?.week===week&&t.got[id].length&&row.adds.length===t.got[id].filter(v=>!Array.isArray(v)).length;
  }))return open('Incomplete transaction');
  if(t.year===end&&week>source(end).through)return open('Awaiting games');
  const byPlayer=db.startsFor(t);
  const cleared=transactions.indexOf(moves[0]);
  const afterTrade=r=>r.add?.year===t.year&&r.add.id&&transactions.findIndex(m=>m.id===r.add.id)>=cleared;
  function score(pid,draft){
    if(!boxes.players[pid])return {issue:'Missing player history'};
    // A Sunday starter can be dealt before the week closes. Only count
    // a start that week under this acquisition or a later one. Week 1
    // includes the entire offseason, often with several successive trades.
    const starts=(byPlayer.get(pid)||[]).filter(r=>draft?r.year>=draft.year:
      r.year>t.year||r.year===t.year&&(r.week>week||r.week===week&&afterTrade(r)));
    return {pid,starts,points:sum(starts,r=>Math.round(r.points*100))};
  }
  function selection(v){
    if(v[0]>end)return {v,issue:'Undrafted pick'};
    const draft=db.picks.get(t.league+'/'+assetKey(v));
    if(!draft||draft.year<t.year)return {v,issue:'Unverified pick'};
    const byId=source(draft.year).ledger.draft;
    const matches=Object.keys(byId).filter(k=>byId[k]===draft.n);
    return matches.length===1?{v,draft,...score(matches[0],draft)}:{v,issue:'Unverified selection'};
  }
  const sides=ids.map(id=>{
    // Archive names and current player names can differ. Match the entire
    // player package by league, transaction and recipient, never by position.
    const {adds}=moves.find(m=>m.owner===id);
    const items=[...adds.map(pid=>({v:playerName(pid),...score(pid)})),
      ...t.got[id].filter(Array.isArray).map(selection)];
    return {id,items,points:items.some(a=>a.issue)?null:sum(items,a=>a.points)};
  });
  const reason=sides.flatMap(s=>s.items).find(a=>a.issue)?.issue;
  if(!reason){
    const diff=sides[0].points-sides[1].points;
    sides[0].margin=diff;
    sides[1].margin=-diff;
  }
  return {t,week,sides,reason};
}

function tradeRecords(f,y){
  const db=tradeSources();
  const rows=deals.filter(t=>inFormat(t,f)&&(y==='all'||t.year===Number(y))).map(t=>gradeTrade(t,db));
  const standings=active.filter(a=>f==='both'||a[f+'Active']).map(({id})=>{
    const record={id,w:0,l:0,t:0,open:0,net:0};
    for(const row of rows){
      const side=row.sides.find(s=>s.id===id);
      if(!side)continue;
      if(row.reason){record.open++;continue;}
      record[side.margin>0?'w':side.margin<0?'l':'t']++;
      record.net+=side.margin;
    }
    record.n=record.w+record.l+record.t;
    record.rate=record.n?(record.w+record.t/2)/record.n:null;
    return record;
  }).sort((a,b)=>(b.rate??-1)-(a.rate??-1)||b.w-a.w||b.net-a.net||name(a.id).localeCompare(name(b.id)));
  return {standings,rows};
}

const tradeLine=r=>[r.w,r.l,r.t].join('–');
const tradeDelta=n=>`<b class="vr-delta ${n>0?'vr-plus':n<0?'vr-minus':''}">${signed(n/100)}</b>`;
const tradeRate=r=>r.n?pct(r.w+r.t/2,r.n):'—';

function verdictRules(){
  return `<details class="vr-rules box"><summary>How we score a trade</summary>
    <p>The side with more regular-season starter points since the deal wins. We follow each player in <b>any lineup in that league</b>, even after another trade. The trade week counts only if the start came after the deal. Bench and playoff points stay out.</p>
    <p>A pick follows the player actually drafted at that slot, even if someone else made the selection. We count the original package once per deal. Later trades get their own grades. An undrafted pick or a gap in the records leaves the whole deal open.</p>
    <p>Trade year filters when the deal happened. Redraft ends with that season. Dynasty runs through the latest saved regular-season week. Older trades have had more time to produce. Grades can change and include no projection for future value.</p>
    <p>Equal points earn a tie, worth half a win in win percentage. Net points add up the margins of graded deals. For starts made only for the original recipient, see <a href="#office/both">Front office</a>.</p></details>`;
}

function verdictTable(standings,path){
  return section('Owner standings')+'<p class="fine">Choose an owner to see their worst deals first. Ranked by win percentage, then wins and net points.</p>'+
    '<div class="box vr-table">'+table(['Owner','W–L–T','Win %','Open','Net pts'],standings.map(r=>tr(
      `<a class="owner" href="#${path}/${r.id}/worst">${name(r.id)}</a>`,
      tradeLine(r),tradeRate(r),r.open,r.n?tradeDelta(r.net):'—'
    )))+'</div>';
}

function verdictSide(side,l,full){
  const item=a=>{
    const label=a.pid?bxLink(a.pid,l):assetLink(a.v,l);
    const pick=a.draft?`<small>${assetLink(a.v,l)} → #${a.draft.n} by ${name(a.draft.id)}</small>`:'';
    const log=full&&a.starts?.length?`<details class="vr-log"><summary>${a.starts.length} starts · View box scores</summary>
      ${a.starts.map(r=>`<a href="#box/${l}/${r.year}/${r.week}/${r.owner}"><span>${r.year} · W${r.week} · ${name(r.owner)}</span><b>${fixed(r.points)}</b></a>`).join('')}</details>`:'';
    return `<li><div class="vr-split"><span>${label}</span><b>${a.points==null?'—':fixed(a.points/100)}</b></div>
      ${pick}${log||`<small>${a.issue||(a.starts?a.starts.length+(a.starts.length===1?' start':' starts'):'')}</small>`}</li>`;
  };
  return `<section><div class="vr-split"><h3>${owner(side.id,l)} received</h3><strong>${side.points==null?'—':fixed(side.points/100)}</strong></div>
    <ul>${side.items.map(item).join('')}</ul></section>`;
}

function verdictCard(row,id,path,first,full=false){
  const {t,sides,reason}=row;
  const focus=sides.find(s=>s.id===id)||sides.find(s=>s.margin>0)||sides[0];
  const others=sides.filter(s=>s!==focus);
  const result=reason?'Open':!focus.margin?'Tie':id==='all'?name(focus.id)+' won':focus.margin>0?'Win':'Loss';
  const margin=reason?`<small>${reason}</small>`:tradeDelta(focus.margin)+' pts';
  const summary=`<span><small>${labels[t.league]} · ${day(t.date)}</small>${name(focus.id)} vs. ${others.map(s=>name(s.id)).join(', ')}</span>
    <span>${result}<span class="vr-margin">${margin}</span></span>`;
  const body=`<div class="vr-packages">${[focus,...others].map(s=>verdictSide(s,t.league,full)).join('')}</div>
    <div class="vr-links">${tradeTreeLink(t)}${full?'':`<a href="#${path}/${id}/${t.id}">Deal &amp; box scores ›</a>`}</div>`;
  return full?`<article class="box vr-deal"><div class="vr-head">${summary}</div>${body}</article>`:
    `<details class="box vr-deal"${first?' open':''}><summary class="vr-head">${summary}</summary>${body}</details>`;
}

function verdictView(f,y,z,q){
  const id=valid(z)?z:'all',all=id==='all',path=`verdicts/${f}/${y}`;
  const {standings,rows}=tradeRecords(f,y);
  const record=standings.find(r=>r.id===id);
  const list=rows.filter(r=>all||Object.hasOwn(r.t.got,id));
  const focus=list.find(r=>r.t.id===q);
  const intro=title('Front office · Unofficial',all?'Trade records':name(id)+'’s trade record',
    'Who got more starter points? We follow the players and draft picks across every lineup in the league. Through '+day(current.asOf)+'.');
  if(focus)return intro+`<div class="jumpLinks"><a href="#${path}/${id}">All deals in this view</a>
      ${focus.sides.map(s=>`<a href="#verdicts/${f}/all/${s.id}/worst">${name(s.id)}’s record</a>`).join('')}</div>`+
    verdictCard(focus,id,path,true,true)+verdictRules();
  const sorts=[...(all?[['big','Largest margins']]:[['worst','Worst first'],['best','Best first']]),['recent','Newest first'],['open','Open first']];
  const order=sorts.some(([key])=>key===q)?q:sorts[0][0];
  const header=intro+formatTabs('verdicts',f,`/${y}/${id}/${order}`)+
    `<div class="filters vr-filters">${choose('Owner','vrOwner',ownerChoices(true),id)}
      ${choose('Trade year','vrYear',[['all','All years'],...yearOptions('both')],y)}
      ${choose('Deal order','vrOrder',sorts,order)}</div>`;
  if(!list.length)return header+empty('No trades in this selection. Try another owner, year or league.')+verdictRules();
  const graded=list.filter(r=>!r.reason);
  const margin=r=>all?Math.abs(r.sides[0].margin):r.sides.find(s=>s.id===id).margin;
  if(order!=='recent')list.sort((a,b)=>{
    const open=Number(!!a.reason)-Number(!!b.reason);
    if(order==='open')return -open;
    if(a.reason||b.reason)return open;
    return (order==='worst'?1:-1)*(margin(a)-margin(b));
  });
  const hero=all?`<div class="vr-banner"><div>${kicker('Trade archive')}<h2>${list.length} deals · ${graded.length} graded</h2></div>
      <p>${list.length-graded.length} open · ${standings.length} owners</p></div>`:
    `<div class="vr-banner"><div>${kicker(name(id)+' · W–L–T')}<h2>${tradeLine(record)}</h2></div>
      <div><b>${tradeRate(record)} win rate · ${record.n?signed(record.net/100):'—'} net pts</b>
      <p>${list.length} deals · ${record.n} graded · ${record.open} open</p></div></div>`;
  return header+hero+verdictRules()+(all?verdictTable(standings,path):'')+
    section(all?'Every deal':name(id)+'’s deals',all?'trades/'+f:path,all?'Trade tracker ›':'All owners ›')+
    `<p class="fine">${sorts.find(([key])=>key===order)[1]} · Open a deal to compare both sides.</p>`+
    list.map((r,i)=>verdictCard(r,id,path,i===0)).join('');
}

function bindVerdicts(f){
  const who=$('vrOwner'),when=$('vrYear'),order=$('vrOrder');
  if(!who)return;
  who.onchange=when.onchange=order.onchange=()=>{
    location.hash=`verdicts/${f}/${when.value}/${who.value}/${order.value}`;
  };
}
