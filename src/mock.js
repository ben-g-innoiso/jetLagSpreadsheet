'use strict';

// Editable practice pool. A new season must never inherit the previous class as rookies.
const mockProspects={
  2027:`WR Jeremiah Smith
QB Drew Mestemaker
WR Charlie Becker
RB Jadan Baugh
QB CJ Carr
WR Nick Marsh
WR Jackson Harris
QB Darian Mensah
RB Kewan Lacy
QB Austin Simmons
TE Trey'Dez Green
WR Cam Coleman
RB Nate Frazier
WR Reed Harris
QB Trinidad Chambliss
WR KJ Duff
TE Jamari Johnson
RB Ahmad Hardy
RB Dylan Riley
QB Arch Manning
RB J'Koby Williams
QB Dante Moore
RB LJ Martin
WR Ryan Wingo
RB Justice Haynes
QB LaNorris Sellers
TE Luke Reynolds
WR Ryan Williams
RB Isaac Brown
RB Mark Fletcher Jr.
WR Collin Dixon
RB Wayshawn Parker
RB Cam Cook
WR Bryant Wesco Jr.
QB Jayden Maiava
RB Jamal Roberts
WR Nyck Harbor
TE DJ Vonnahme
RB Raleek Brown
WR Cayden Lee
WR Mario Craver
RB DeSean Bishop
WR Deuce Alexander
RB Aiden Flora
QB Brendan Sorsby
WR Carlos Hernandez
RB Cole Tabb
TE Terrance Carter Jr.
WR Isaiah Sategna
RB Fluff Bothwell
WR Anthony Evans III
QB Byrum Brown`
};
function mockPool(text){
  const seen=new Set(),pool=[];
  for(const line of text.trim().split(/\n/)){
    if(!line.trim())continue;
    const match=line.trim().match(/^(QB|RB|WR|TE|K|DEF)\s+(.{1,60})$/i);
    if(!match||seen.has(match[2].toLowerCase()))return null;
    seen.add(match[2].toLowerCase());
    pool.push({pos:match[1].toUpperCase(),player:match[2],rank:pool.length+1});
  }
  return pool;
}
function mockOrder(s,seats){
  const dynasty=s.league==='dynasty';
  const transfer=dynasty?offseasonCapital(s).picks.filter(p=>p.y===s.year+1):[];
  const rounds=dynasty?s.rounds:Math.floor(offseasonSnap(s).draft.length/seats.length);
  return Array.from({length:rounds},(_,i)=>{
    const order=!dynasty&&i%2?seats.slice().reverse():seats;
    return order.map((origin,j)=>({
      slot:(i+1)+'.'+String(j+1).padStart(2,'0'),round:i+1,origin,
      id:transfer.find(p=>p.r===i+1&&p.origin===origin)?.id||origin
    }));
  }).flat();
}
function mockSwap(order,first,second,cursor){
  const a=order[first],b=order[second];
  if(!Number.isInteger(first)||!Number.isInteger(second)||!a||!b||first<cursor||second<cursor||a.id===b.id)return false;
  [a.id,b.id]=[b.id,a.id];
  return true;
}
function mockHabits(s){
  const rows=snapshots.filter(v=>v.league===s.league&&v.year<=s.year&&
    (s.league==='redraft'||v.draft.length<=s.rounds*offseasonOwners(s).length)).flatMap(v=>v.draft);
  return Object.fromEntries(offseasonOwners(s).map(k=>{
    const picks=rows.filter(d=>d[2]===k);
    const rounds={};
    for(const [,r,,,pos] of picks){
      const count=rounds[r]??={};
      count[pos]=(count[pos]||0)+1;
    }
    return [k,{rounds,n:picks.length}];
  }));
}
function mockChoice(pool,seat,habits,random=Math.random){
  const count=habits[seat.id]?.rounds[seat.round]||{};
  // A small sample can nudge a selection but never force a position.
  const spread=2+Math.min(seat.round,6);
  const weights=pool.slice(0,spread*3).map((p,i)=>Math.exp(-i/spread)*(1+Math.min(3,count[p.pos]||0)*.45));
  let target=random()*sum(weights,n=>n);
  for(const [i,v] of weights.entries())if((target-=v)<=0)return i;
  return weights.length-1;
}
function mockOdds(pool,upcoming,habits,random=Math.random){
  const hits=new Map(pool.map(p=>[p,0]));
  for(let i=0;i<100;i++){
    const remaining=pool.slice();
    for(const seat of upcoming)remaining.splice(mockChoice(remaining,seat,habits,random),1);
    for(const p of remaining)hits.set(p,hits.get(p)+1);
  }
  return hits;
}
// Fill only open games for practice. Respect byes, settled games and the two
// bracket paths so that a bye team can never draft in the first exit pair.
function mockRookieSeats(s){
  const order=dynastyDraftOrder(s);
  if(!order.groups||order.groups.length===3)return order.rows.map(r=>r.id);
  const games=postseason.seasons.find(v=>v.league===s.league&&v.year===s.year).winners.filter(g=>!(g.place>1));
  const totals=new Map(order.rows.map(r=>[r.id,r.maxPF]));
  const picks=new Map();
  for(const round of [1,2,3]){
    for(const g of poResolve(games,picks)){
      if(g.round!==round||g.final||!g.a||!g.b)continue;
      const a=totals.get(g.a),b=totals.get(g.b);
      const advanceA=a===null||b===null||a===b?name(g.a).localeCompare(name(g.b))>0:a>b;
      picks.set(g.match,{a:g.a,b:g.b,winner:advanceA?g.a:g.b});
    }
  }
  return dynastyDraftOrder(s,poResolve(games,picks)).rows.map(r=>r.id);
}
function mockSetup(s){
  const snap=offseasonSnap(s),dynasty=s.league==='dynasty';
  const seats=dynasty?mockRookieSeats(s):
    snap.draft.filter(d=>d[1]===1).map(d=>d[2]);
  const board=dynasty?mockProspects[s.year+1]||'':snap.draft.map(d=>d[4]+' '+d[3]).join('\n');
  return {seats,board};
}
function mockView(s,id){
  const dynasty=s.league==='dynasty';
  const {seats,board}=mockSetup(s);
  if(!seats.length||new Set(seats).size!==seats.length||seats.length!==offseasonOwners(s).length||seats.some(k=>!Object.hasOwn(s.rosters,k)))return empty('Draft seats unavailable.');
  const controls=seats.map((k,i)=>[k,(i+1)+' · '+museumTeam(k)]);
  return offseasonLead('Unofficial simulation · '+labels[s.league],dynasty?(s.year+1)+' rookie mock':'Redraft practice',
    (dynasty?'Provisional playoff order. For practice, higher Max PF advances in undecided games. Lower Max PF picks first among teams out in the same round. Ties and missing totals use alphabetical placeholders.':
      'Practice a snake draft with the '+s.year+' picks and player pool. Lineup requirements aren’t enforced.')+
    ' Pick a seat above or spectate. Leaving resets the draft.')+
    `<div id="mock" data-owner="${id}" data-league="${s.league}">
      <details class="box jl-note" id="mock-setup"><summary>Edit draft order and player rankings</summary>
      <p>Swap original seats to set the order. The rights to traded picks follow each original seat.</p>
      <div id="mock-order">${choose('First seat','mock-first',controls,seats[0])}${choose('Second seat','mock-second',controls,seats[1])}
      <button type="button" data-move="seat">Swap seats</button></div>
      <label>Rank players, one per line. Start each line with QB, RB, WR, TE, K or DEF.
        <textarea id="mock-input" rows="8" maxlength="20000">${esc(board)}</textarea></label>
      <button type="button" data-move="apply">Use this board</button></details>
      <p id="mock-message" role="status"></p><div id="mock-stage"></div>
      <details class="box jl-note"><summary>How picks are simulated</summary>
        <p>Opponents draw from the highest remaining players, with more variation in later rounds. Each previous pick at that position in the same round adds 45% to its relative weight, capped at three picks. Rookie drafts exclude the startup. With no history the model uses board order and randomness.</p>
        <p>Availability is the share of 100 simulations where a player survives until your next turn. If you’re on the clock, it assumes you pass this pick. Estimates update with each selection.</p>
        ${dynasty&&s.year===2026?`<p>December 2026 practice board · Jet Lag order. Prospect references include
          <a href="https://www.dynastynerds.com/mock/2027-superflex-rookie-mock-draft-4-0/embed/">Dynasty Nerds</a>,
          <a href="https://www.rotoballer.com/2027-fantasy-football-rookie-mock-draft-december-updates-2qb/2021037">RotoBaller</a> and
          <a href="https://fantasytrade.pro/dynasty-rookie-mock-draft/">FantasyTrade Pro</a>.</p>`:''}
      </details></div>`;
}
function bindMock(s){
  const root=$('mock');
  if(!root)return;
  const id=root.dataset.owner,stage=$('mock-stage'),notice=$('mock-message'),setup=$('mock-setup');
  const {seats}=mockSetup(s),habits=mockHabits(s);
  let order=mockOrder(s,seats),pool=[],log=[],original;
  const validBoard=rows=>rows&&rows.length>=order.length;
  function options(ours){
    return order.flatMap((v,i)=>{
      if(i<log.length||id!=='all'&&(id===v.id)!==ours)return [];
      return [[i,v.slot+' · '+museumTeam(v.id)]];
    });
  }
  function render(){
    const cursor=log.length,seat=order[cursor],turn=seat?.id===id;
    const next=order.findIndex((v,i)=>v.id===id&&i>cursor);
    const odds=next<0?null:mockOdds(pool,order.slice(cursor+Number(turn),next),habits);
    const history=log.map((p,i)=>tr(order[i].slot,name(order[i].id),esc(p.player),p.pos,p.rank));
    const mine=log.flatMap((p,i)=>order[i].id===id?[order[i].slot+' · '+esc(p.player)]:[]);
    const give=options(true),get=options(false);
    const partner=get.find(([i])=>order[i].id!==order[give[0]?.[0]]?.id);
    setup.hidden=cursor>0;
    stage.innerHTML=`<section class="box jl-note">
      ${kicker(cursor+' of '+order.length+' picks · '+(id==='all'?'Spectating':name(id)))}
      <h2 tabindex="-1" id="mock-clock">${seat?seat.slot+' · '+name(seat.id)+(turn?' · Your pick':' on the clock'):'Draft complete'}</h2>
      ${seat?`<p>${name(seat.id)} has made ${habits[seat.id]?.n||0} archived picks. ${Object.entries(habits[seat.id]?.rounds[seat.round]||{}).map(([pos,n])=>n+' '+pos).join(' · ')||'No picks'} in round ${seat.round}.</p>`:''}
      ${id==='all'?'':`<p><b>Your remaining picks</b> · ${give.map(([i])=>order[i].slot).join(', ')||'None'}</p>
        <p><b>Your class</b> · ${mine.join(' / ')||'No selections yet'}</p>`}
      <div class="mk-tools">
        ${seat?`${!turn&&next>=0?'<button data-move="skip">Sim to my pick</button>':''}
        <button data-move="step">Auto-pick one</button><button data-move="end">Sim to end</button>`:''}
        ${cursor?'<button data-move="undo">Undo last pick</button>':''}<button data-move="reset">Restart</button></div>
      ${give.length&&partner?`<details><summary>Trade remaining picks</summary><div class="mk-tools">
        ${choose('Send','mock-give',give,give[0][0])}${choose('Receive','mock-get',get,partner[0])}<button data-move="trade">Swap picks</button></div></details>`:''}</section>
      ${seat?`<div class="mk-layout"><div>
        ${section('Available players')}
        ${odds?`<p class="fine">Chance of lasting to ${order[next].slot} in 100 simulations${turn?' if you pass now':''}.</p>`:''}
        <div class="mk-filter"><input id="mock-search" type="search" aria-label="Search available players" placeholder="Find a player">
          <select id="mock-pos" aria-label="Position"><option value="">All</option>${[...new Set(pool.map(p=>p.pos))].sort().map(pos=>`<option>${pos}</option>`).join('')}</select></div>
        <small id="mock-count" role="status"></small>
        <div class="mk-scroll" id="mock-players">${pool.map((p,i)=>`<div class="mk-row"><small>#${p.rank} · ${p.pos}</small><b>${esc(p.player)}</b>
          ${odds?`<span>${odds.get(p)}%</span>`:''}${turn?`<button data-move="draft" data-index="${i}" aria-label="Draft ${esc(p.player)}">Draft</button>`:''}</div>`).join('')}</div>
        </div><div>${section(s.league==='dynasty'?'Practice order':'Draft order')}<div class="mk-scroll">${order.map((v,i)=>`<div class="mk-row${v.id===id?' mk-mine':''}${cursor===i?' mk-current':''}"><small>${v.slot}</small><b>${name(v.id)}</b>
          <span>${log[i]?esc(log[i].player):cursor===i?'On the clock':v.id!==v.origin?'via '+name(v.origin):'—'}</span></div>`).join('')}</div></div></div>`:''}
      ${history.length?section('Selections')+table(['Pick','Owner','Player','Pos','Board rank'],history.reverse()):''}`;
    if(!seat)return;
    const search=$('mock-search'),position=$('mock-pos'),players=$('mock-players');
    const filter=()=>{
      const term=search.value.trim().toLowerCase();
      let count=0;
      for(const [i,p] of pool.entries()){
        const match=(!position.value||p.pos===position.value)&&p.player.toLowerCase().includes(term);
        players.children[i].hidden=!match;
        if(match)count++;
      }
      players.scrollTop=0;
      $('mock-count').textContent=count?count+' available':'No players match these filters.';
    };
    position.onchange=search.oninput=filter;
    const current=stage.querySelector('.mk-current');
    if(current)current.parentElement.scrollTop=current.offsetTop-90;
  }
  function apply(){
    const rows=mockPool($('mock-input').value);
    if(!validBoard(rows)){
      setup.open=true;
      notice.textContent='Enter at least '+order.length+' unique names with positions.';
      return;
    }
    original=rows;pool=rows.slice();setup.open=false;notice.textContent='';render();
  }
  apply();
  root.onclick=e=>{
    const button=e.target.closest('[data-move]');
    if(!button)return;
    notice.textContent='';
    const action=button.dataset.move;
    if(action==='apply')return apply();
    if(action==='seat'){
      const a=seats.indexOf($('mock-first').value),b=seats.indexOf($('mock-second').value);
      [seats[a],seats[b]]=[seats[b],seats[a]];
      order=mockOrder(s,seats);
      for(const k of ['mock-first','mock-second']){
        [...$(k).options].forEach((option,i)=>{option.value=seats[i];option.textContent=(i+1)+' · '+museumTeam(seats[i]);});
      }
      notice.textContent='Order updated. Simulated trades cleared.';
      if(original)render();
      return;
    }
    if(action==='trade'){
      if(!mockSwap(order,+$('mock-give').value,+$('mock-get').value,log.length)){
        notice.textContent='Select picks from two different managers.';return;
      }
      notice.textContent='Simulated pick swap applied.';
    }else if(action==='reset'){
      order=mockOrder(s,seats);pool=original.slice();log=[];
    }else if(action==='undo'){
      pool.push(log.pop());pool.sort((a,b)=>a.rank-b.rank);
    }else{
      do{
        const index=action==='draft'?+button.dataset.index:mockChoice(pool,order[log.length],habits);
        log.push(pool.splice(index,1)[0]);
      }while(log.length<order.length&&(action==='end'||(action==='skip'&&order[log.length].id!==id)));
    }
    render();
    $('mock-clock').focus({preventScroll:true});
    $('mock-clock').scrollIntoView({block:'start'});
  };
}
