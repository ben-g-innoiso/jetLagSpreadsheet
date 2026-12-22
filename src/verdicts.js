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

// Keep both market verdicts independent of the points book. A missing
// quote on either side leaves just that comparison open.
function marketComparison(row,prices){
  const {t,sides}=row;
  if(t.league!=='dynasty'||!prices?.trades||!row.week||sides.length!==2)return null;
  const history=prices.trades.history[t.date]||{},latest=prices.latest;
  function price(item){
    const pick=Array.isArray(item.v);
    const generic=pick?`pick:${item.v[0]}:${item.v[1]}`:null;
    const slot=item.draft?String((item.draft.n-1)%12+1).padStart(2,'0'):null;
    const exact=slot&&history[generic+'.'+slot];
    const then=pick?exact||history[generic]:history[item.pid];
    const current=latest.players[item.pid];
    const now=item.pid?(current?[current[3],latest.asOf]:null):
      item.issue==='Undrafted pick'?prices.trades.future[generic]:null;
    return {then:then||null,now:now||null,kind:!pick?'':item.v[0]===2022?'Startup pick':
      exact?item.v[1]+'.'+slot:'Round estimate'};
  }
  const packages=sides.map(s=>{
    const items=s.items.map(price);
    const total=k=>items.length&&items.every(a=>Number.isSafeInteger(a[k]?.[0])&&a[k][0]>0)?
      sum(items,a=>a[k][0]):null;
    return {id:s.id,items,then:total('then'),now:total('now')};
  });
  function verdict(k){
    const [a,b]=packages;
    if(a[k]===null||b[k]===null)return null;
    const margin=a[k]-b[k];
    return {margin,winner:margin>0?a.id:margin<0?b.id:null};
  }
  const then=verdict('then'),now=verdict('now');
  const dates=new Set(packages.flatMap(s=>s.items.map(a=>a.then?.[1])).filter(Boolean));
  const asOf=dates.size===1?[...dates][0]:null;
  return {packages,then,now,asOf,flip:!!(then?.winner&&now?.winner&&then.winner!==now.winner)};
}

function verdictMargin(row,id,mode){
  if(mode==='then'||mode==='now'){
    const outcome=row.market?.[mode];
    return outcome?outcome.margin*(row.sides[0].id===id?1:-1):null;
  }
  return row.sides.find(s=>s.id===id)?.margin??null;
}

function tradeRecords(f,y,mode='points'){
  const db=tradeSources();
  const rows=deals.filter(t=>inFormat(t,f)&&(y==='all'||t.year===Number(y))).map(t=>gradeTrade(t,db));
  for(const row of rows)row.market=marketComparison(row,market);
  const standings=active.filter(a=>f==='both'||a[f+'Active']).map(({id})=>{
    const record={id,w:0,l:0,t:0,open:0,net:0};
    for(const row of rows){
      const side=row.sides.find(s=>s.id===id);
      if(!side)continue;
      const margin=verdictMargin(row,id,mode);
      if(margin===null){record.open++;continue;}
      record[margin>0?'w':margin<0?'l':'t']++;
      record.net+=margin;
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

const marketNumber=n=>n==null?'—':n.toLocaleString('en-US');
const marketLeader=o=>!o?'No quote':o.winner?name(o.winner):'Tie';
const marketCredit='<a href="https://statsguyfantasy.com" target="_blank" rel="noopener noreferrer">Data from Stats Guy Fantasy</a>';

function verdictRules(showMarket=false,f='both',id='all',y='all'){
  return `<details class="vr-rules box"><summary>How we score a trade</summary>
    ${showMarket?`<p><b>Market then</b> adds the Superflex values of the assets received. We use the last available prices before the archived UTC trade date, looking back up to 14 days. Before the rookie draft we use a generic price for the year and round. Once the draft starts, we use the slot price when available. Startup picks have no rookie price.</p>
    <p><b>Market now</b> uses the latest prices for those same players. A drafted pick becomes the player chosen with it. An unused pick keeps its round estimate. A missing price leaves that comparison open for both owners. “Winner changed” means opposite owners led on two fully priced dates. Ties don’t count as changes.</p>
    <p>These prices estimate trade value across leagues with Superflex, four-point passing TDs and no TE premium. Pick prices use 12 teams. Compare packages within each date. We add no bonus for a roster spot or a bundle of players. ${marketCredit}.</p>`:''}
    <p>The side with more regular-season starter points since the deal wins. We follow each player in <b>any lineup in that league</b>, even after another trade. The trade week counts only if the start came after the deal. Bench and playoff points stay out.</p>
    <p>A pick follows the player actually drafted at that slot, even if someone else made the selection. We count the original package once per deal. Later trades get their own grades. An undrafted pick or a gap in the records leaves the whole deal open.</p>
    <p>Trade year filters when the deal happened. Redraft ends with that season. Dynasty runs through the latest saved regular-season week. Older trades have had more time to produce. Grades can change and include no projection for future value.</p>
    <p>Equal points earn a tie, worth half a win in win percentage. Net points add up the margins of graded deals. For starts made only for the original recipient, see <a href="#office/${f==='redraft'?'redraft':'dynasty'}/review/${y}/${id}">Recipient points</a>.</p></details>`;
}

function verdictTable(standings,path,mode){
  const points=mode==='points',suffix=points?'':'/'+mode;
  return section('Owner standings')+'<p class="fine">Choose an owner to see their worst deals first. Ranked by win percentage, then wins and net '+(points?'points':'market value')+'.</p>'+
    '<div class="box vr-table">'+table(['Owner','W–L–T','Win %','Open',points?'Net pts':'Net value'],standings.map(r=>tr(
      `<a class="owner" href="#${path}/${r.id}/worst${suffix}">${name(r.id)}</a>`,
      tradeLine(r),tradeRate(r),r.open,r.n?(points?tradeDelta(r.net):marketNumber(r.net)):'—'
    )))+'</div>';
}

function marketSummary(row){
  const m=row.market;
  if(!m)return '';
  const tile=(label,verdict)=>{
    const margin=verdict?.margin;
    return `<div><small>${label}</small><b>${marketLeader(verdict)}</b>
      <span>${verdict?margin?'+'+marketNumber(Math.abs(margin))+' value':'Equal value':'Incomplete prices'}</span></div>`;
  };
  const lead=row.sides.find(s=>s.margin>0);
  return `<div class="vr-comparison">
    ${tile('Market then',m.then)}${tile('Market now',m.now)}
    <div><small>Starter pts</small><b>${row.reason?'Open':lead?name(lead.id):'Tie'}</b>
      <span>${row.reason||(!lead?'Equal points':signed(lead.margin/100)+' pts')}</span></div></div>`;
}

function verdictSide(side,l,full,prices,asOf){
  const value=(v,isNow)=>v?`<b>${marketNumber(v[0])}</b>${v[1]===(isNow?market.latest.asOf:asOf)?'':`<small>${day(v[1])}</small>`}`:'<small>No quote</small>';
  const item=(a,i)=>{
    const label=a.pid?bxLink(a.pid,l):assetLink(a.v,l);
    const quote=prices?.items[i];
    const pick=a.draft?`<small>${assetLink(a.v,l)} → <a href="#assets/${l}/grades/${a.draft.year}/${a.draft.id}/career/${a.draft.n}">#${a.draft.n} by ${name(a.draft.id)} ›</a></small>`:'';
    const log=full&&a.starts?.length?`<details class="vr-log"><summary>${a.starts.length} starts · View box scores</summary>
      ${a.starts.map(r=>`<a href="#box/${l}/${r.year}/${r.week}/${r.owner}"><span>${r.year} · W${r.week} · ${name(r.owner)}</span><b>${fixed(r.points)}</b></a>`).join('')}</details>`:'';
    const info=log||`<small>${a.issue||(a.starts?a.starts.length+(a.starts.length===1?' start':' starts'):'')}</small>`;
    const pts=a.points==null?'—':fixed(a.points/100);
    if(!quote)return `<li><div class="vr-split"><span>${label}</span><b>${pts}</b></div>${pick}${info}</li>`;
    return `<li><div class="vr-prices"><div>${label}${pick}${quote.kind?`<small>Then · ${quote.kind}</small>`:''}</div>
      <div>${value(quote.then,false)}</div><div>${value(quote.now,true)}</div><b>${pts}</b></div>${info}</li>`;
  };
  const pts=side.points==null?'—':fixed(side.points/100);
  const title=prices?`<h3>${owner(side.id,l)} received</h3>
    <div class="vr-prices vr-columns"><span>Asset</span><span>Then</span><span>Now</span><span>Pts</span></div>`:
    `<div class="vr-split"><h3>${owner(side.id,l)} received</h3><strong>${pts}</strong></div>`;
  return `<section>${title}<ul>${side.items.map(item).join('')}</ul>
    ${prices?`<div class="vr-prices vr-totals"><b>Total</b><b>${marketNumber(prices.then)}</b><b>${marketNumber(prices.now)}</b><b>${pts}</b></div>`:''}</section>`;
}

function verdictCard(row,id,path,first,full=false,mode='points'){
  const {t,sides,reason,market:m}=row;
  const focus=sides.find(s=>s.id===id)||sides.find(s=>verdictMargin(row,s.id,mode)>0)||sides[0];
  const others=sides.filter(s=>s!==focus);
  const result=reason?'Open':!focus.margin?'Tie':id==='all'?name(focus.id)+' won':focus.margin>0?'Win':'Loss';
  const margin=reason?`<small>${reason}</small>`:tradeDelta(focus.margin)+' pts';
  const matchup=`<span><small>${labels[t.league]} · ${day(t.date)}</small>${name(focus.id)} vs. ${others.map(s=>name(s.id)).join(', ')}</span>`;
  const summary=m?`<span class="vr-pair">${matchup}${m.flip?'<small class="vr-flip">Winner changed</small>':''}</span>${marketSummary(row)}`:
    `${matchup}<span>${result}<span class="vr-margin">${margin}</span></span>`;
  const suffix=mode==='points'?'':'/'+mode;
  const body=`<div class="vr-packages">${[focus,...others].map(s=>verdictSide(s,t.league,full,m?.packages.find(p=>p.id===s.id),m?.asOf)).join('')}</div>
    ${m?`<div class="vr-source">Superflex · ${m.asOf?'Then '+day(m.asOf)+' · ':''}Now ${day(market.latest.asOf)} · ${marketCredit}</div>`:''}
    <div class="vr-links">${tradeTreeLink(t)}${full?'':`<a href="#${path}/${id}/${t.id}${suffix}">Deal &amp; box scores ›</a>`}</div>`;
  const head='vr-head'+(m?' vr-market':'');
  return full?`<article class="box vr-deal"><div class="${head}">${summary}</div>${body}</article>`:
    `<details class="box vr-deal"${first?' open':''}><summary class="${head}">${summary}</summary>${body}</details>`;
}

function verdictReceipt(t,id){
  const s=typeof officeData==='function'&&officeData(t.league,t.year);
  if(!s||!boxSeason(t.league,t.year))return '';
  return '<details class="box vr-receipt"><summary>Points scored for the original recipients</summary>'+
    '<p class="fine">Only starts for the receiving team before the player left count here. Picks are shown separately. The trade grade above follows assets across all lineups.</p>'+
    officeReceipt(s,id,officeScore(s),t,true)+'</details>';
}
function verdictView(f,y,z,q,metric,offset){
  const id=valid(z)?z:'all',all=id==='all',path=`verdicts/${f}/${y}`;
  const showMarket=f!=='redraft'&&!!market?.trades;
  const modes=[['points','Starter points'],['then','Market then'],['now','Market now']];
  const mode=showMarket&&f==='dynasty'&&modes.some(([k])=>k===metric)?metric:'points';
  const points=mode==='points',suffix=points?'':'/'+mode;
  const {standings,rows}=tradeRecords(f,y,mode);
  const record=standings.find(r=>r.id===id);
  const list=rows.filter(r=>all||Object.hasOwn(r.t.got,id));
  const focus=list.find(r=>r.t.id===q);
  const compare=showMarket&&(!focus||focus.market);
  const intro=title('Trades · Unofficial',all?'Trade records':name(id)+'’s trade record',
    compare?'Compare the market before each Dynasty trade with what those assets are worth now. Starter points follow the original packages across all league lineups.':
      'Who got more starter points? We follow the players and draft picks across every lineup in the league. Through '+day(current.asOf)+'.');
  if(focus)return intro+`<div class="jumpLinks"><a href="#${path}/${id}/${all?'big':'worst'}${suffix}">All deals in this view</a>
      ${focus.sides.map(s=>`<a href="#verdicts/${f}/all/${s.id}/worst${suffix}">${name(s.id)}’s record</a>`).join('')}</div>`+
    verdictCard(focus,id,path,true,true,mode)+verdictReceipt(focus.t,id)+verdictRules(compare,f,id,y);
  const sorts=[...(all?[['big','Largest margins']]:[['worst','Worst first'],['best','Best first']]),['recent','Newest first'],['open','Open first']];
  if(showMarket)sorts.push(['flips','Changed winners only']);
  const order=sorts.some(([key])=>key===q)?q:sorts[0][0];
  const changed=list.filter(r=>r.market?.flip),priced=list.filter(r=>r.market?.then&&r.market?.now);
  const flips=order==='flips',shown=flips?changed:list;
  const header=intro+formatTabs('verdicts',f,`/${y}/${id}/${order}`)+
    `<div class="filters vr-filters">${choose('Owner','vrOwner',ownerChoices(true),id)}
      ${choose('Trade year','vrYear',[['all','All years'],...yearOptions('both')],y)}
      ${choose('Deal order','vrOrder',sorts,order)}</div>`;
  if(!list.length)return header+empty('No trades in this selection. Try another owner, year or league.')+verdictRules(compare,f,id,y);
  const changes=changed.length===1?'1 changed winner':changed.length+' changed winners';
  const dealsLabel=list.length===1?'1 deal':list.length+' deals';
  const panel=!showMarket||!list.some(r=>r.market)?'':`<div class="vr-tools">
    ${flips?'':f==='dynasty'?`<div><small>Rank by</small><div class="tabs">${modes.map(([k,label])=>`<a href="#${path}/${id}/${order}/${k}"${mode===k?' aria-current="true"':''}>${label}</a>`).join('')}</div></div>`:
      `<a href="#verdicts/dynasty/${y}/${id}/${order}/then">Dynasty market standings ›</a>`}
    <a class="vr-switch" href="#${path}/${id}/${flips?'recent':'flips'}${suffix}">${flips?'Show all deals ›':`${changes} ›`}</a></div>`;
  const margin=r=>verdictMargin(r,all?r.sides[0].id:id,mode);
  const graded=shown.filter(r=>margin(r)!==null);
  if(!flips&&order!=='recent')shown.sort((a,b)=>{
    const ma=margin(a),mb=margin(b);
    const open=Number(ma===null)-Number(mb===null);
    if(order==='open')return -open;
    if(ma===null||mb===null)return open;
    return all?Math.abs(mb)-Math.abs(ma):(order==='worst'?1:-1)*(ma-mb);
  });
  const label=modes.find(([key])=>key===mode)[1];
  const gained=changed.filter(r=>r.market.now.winner===id).length;
  const shift=all?'Newest first':`${gained} swung in favor of ${name(id)} · ${changed.length-gained} against`;
  const hero=flips?`<div class="vr-banner"><div>${kicker('Dynasty · Market then vs. now')}<h2>${changes}</h2></div><p>${shift}</p></div>`:
    all?`<div class="vr-banner"><div>${kicker('Trade archive · '+label)}<h2>${dealsLabel} · ${graded.length} graded</h2></div>
      <p>${list.length-graded.length} open · ${standings.length} owners</p></div>`:
    `<div class="vr-banner"><div>${kicker(name(id)+' · '+label+' · W–L–T')}<h2>${tradeLine(record)}</h2></div>
      <div><b>${tradeRate(record)} win rate · ${!record.n?'—':points?signed(record.net/100):marketNumber(record.net)} net ${points?'pts':'value'}</b>
      <p>${dealsLabel} · ${record.n} graded · ${record.open} open</p></div></div>`;
  const dynastyCount=list.filter(r=>r.t.league==='dynasty').length;
  const coverage=panel?`<p class="vr-source">${priced.length} of ${dynastyCount} Dynasty ${dynastyCount===1?'deal':'deals'} priced both ways · ${day(market.latest.asOf)} · ${marketCredit}</p>`:'';
  const start=Number.isSafeInteger(+offset)&&+offset>0&&+offset<shown.length&&+offset%12===0?+offset:0;
  const pageLink=(n,label)=>`<a href="#${path}/${id}/${order}/${mode}/${n}">${label}</a>`;
  const pager=shown.length<=12?'':`<div class="grade-pages">
    ${start?pageLink(start-12,'← Previous'):''}
    <span>${start+1}–${Math.min(start+12,shown.length)} of ${shown.length}</span>
    ${start+12<shown.length?pageLink(start+12,'Next →'):''}</div>`;
  return header+panel+hero+coverage+verdictRules(compare,f,id,y)+(all&&!flips?verdictTable(standings,path,mode):'')+
    section(flips?'Changed winners':all?'Deal grades':name(id)+'’s deals',all?'trades/'+f+'/'+y+'/'+id:path,all?'Trade tracker ›':'All owners ›')+
    (shown.length?`<p class="fine">${sorts.find(([key])=>key===order)[1]} · Open a deal to compare both sides.</p>`+
    shown.slice(start,start+12).map((r,i)=>verdictCard(r,id,path,i===0,false,mode)).join('')+pager:empty('No market winners changed in this selection.'));
}

function bindVerdicts(f,metric){
  const who=$('vrOwner'),when=$('vrYear'),order=$('vrOrder');
  if(!who)return;
  who.onchange=when.onchange=order.onchange=()=>{
    location.hash=`verdicts/${f}/${when.value}/${who.value}/${order.value}${f==='dynasty'&&['then','now'].includes(metric)?'/'+metric:''}`;
  };
}
