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
  const habits=Object.fromEntries(offseasonOwners(s).map(k=>{
    const picks=rows.filter(d=>d[2]===k);
    const rounds={};
    for(const [,r,,,pos] of picks){
      const count=rounds[r]??={};
      count[pos]=(count[pos]||0)+1;
    }
    return [k,{rounds,n:picks.length}];
  }));
  if(s.league==='dynasty'&&s.year===year&&boxSeason(s.league,s.year))mockRosters(s,habits);
  return habits;
}

// Use the same regular-season starts and outlook as Team needs and Team grades.
// In Superflex compare QB2s, so one expensive QB cannot mask a lack of depth.
function mockRosters(s,habits){
  const rows=officePositionRows(s,officeScore(s)),slots=boxSeason(s.league,s.year).slots;
  const outlook=new Map(dynastyGrades(s).map(t=>[t.id,t.outlook]));
  for(const team of rows){
    const h=habits[team.id];
    h.outlook=outlook.get(team.id);
    h.needs={};
    for(const p of team.points){
      const required=slots.filter(v=>v===p.pos||(v==='SUPER_FLEX'&&p.pos==='QB')).length;
      const prices=s.rosters[team.id].filter(pid=>boxes.players[pid]?.[1]===p.pos)
        .map(pid=>market?.latest?.players?.[pid]?.[3]).filter(Number.isFinite).sort((a,b)=>b-a);
      h.needs[p.pos]={...p,required,starter:prices[required-1]??null};
    }
  }
  for(const pos of officePositions){
    const peers=rows.map(t=>habits[t.id].needs[pos]);
    // Unavailable observations carry neutral weight, never a zero price or score.
    const gap=(p,measure)=>1-(gmRank(measure(p),peers.map(measure))??.5);
    for(const p of peers){
      p.need=.5*gap(p,v=>v.starts?v.avg:null)+.35*gap(p,v=>v.starter)+.15*gap(p,v=>v.n);
    }
  }
}
function mockNeed(p,taken){
  return p.need*.35**(taken?.[p.pos]||0);
}
function mockWindow(outlook,pos){
  if(outlook==='Contender'||outlook==='Win now')return pos==='RB'?1:.5;
  if(outlook==='Building'||outlook==='Retool')return pos==='QB'||pos==='WR'?1:pos==='RB'?0:.5;
  return .5;
}
// One set of weights drives the live auto-pick, displayed odds and every trial.
function mockWeights(pool,seat,habits,drafted={}){
  const team=habits[seat.id],count=team?.rounds[seat.round]||{};
  const spread=2+Math.min(seat.round,6);
  const candidates=pool.slice(0,spread*3);
  if(!team?.needs)return candidates.map((p,i)=>Math.exp(-i/spread)*(1+Math.min(3,count[p.pos]||0)*.45));
  const supply={};
  for(const {pos} of pool.slice(0,12))supply[pos]=(supply[pos]||0)+1;
  return candidates.map(({pos},i)=>{
    const group=team.needs[pos];
    const board=1-i/(spread*3);
    const need=group?mockNeed(group,drafted[seat.id]):0;
    const history=Math.min(3,count[pos]||0)/3;
    const scarcity=group?.required?group.required/(group.required+(supply[pos]||0)):0;
    const score=45*board+25*need+15*history+10*scarcity+5*mockWindow(team.outlook,pos);
    // At equal positional scores this retains the original exponential rank curve.
    return Math.exp((score-45)/15);
  });
}
function mockChoice(pool,seat,habits,random=Math.random,drafted={}){
  const weights=mockWeights(pool,seat,habits,drafted);
  let target=random()*sum(weights,n=>n);
  for(const [i,v] of weights.entries())if((target-=v)<=0)return i;
  return weights.length-1;
}
// Replace the owner's counts on each pick. Trials can share untouched rows.
function mockRecord(drafted,seat,player){
  const prev=drafted[seat.id],pos=player.pos;
  drafted[seat.id]={...prev,[pos]:(prev?.[pos]||0)+1};
}
function mockDrafted(order,log){
  const drafted={};
  log.forEach((player,i)=>mockRecord(drafted,order[i],player));
  return drafted;
}
function mockOdds(pool,upcoming,habits,random=Math.random,drafted={}){
  const hits=new Map(pool.map(p=>[p,0]));
  for(let i=0;i<100;i++){
    const remaining=pool.slice(),trial={...drafted};
    for(const seat of upcoming){
      const pick=mockChoice(remaining,seat,habits,random,trial);
      const [player]=remaining.splice(pick,1);
      if(habits[seat.id]?.needs)mockRecord(trial,seat,player);
    }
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
function mockReadout(pool,seat,habits,drafted){
  const team=habits[seat.id],taken=drafted[seat.id]||{};
  const history=team.rounds[seat.round]||{};
  const positions=Object.values(team.needs).map(p=>({...p,score:mockNeed(p,taken)}))
    .sort((a,b)=>b.score-a.score);
  const weights=mockWeights(pool,seat,habits,drafted),total=sum(weights,n=>n);
  const share=Object.fromEntries(officePositions.map(pos=>[pos,0]));
  weights.forEach((w,i)=>{
    const pos=pool[i].pos;
    share[pos]=(share[pos]||0)+100*w/total;
  });
  const bars=Object.entries(share).sort((a,b)=>b[1]-a[1]).map(([pos,n])=>
    `<div><b>${pos}</b> ${n>0&&n<1?'&lt;1':Math.round(n)}%<i aria-hidden="true" style="--share:${n}%"></i></div>`).join('');
  return `<div class="mk-report">
    <div><small class="kicker">${team.outlook==='Incomplete'?'Team needs':team.outlook+' · Top needs'}</small>
      <strong>${positions.slice(0,2).map(p=>p.pos).join(' / ')}</strong></div>
    <div><small class="kicker">Auto-pick odds · ${seat.slot}</small><div class="mk-shares">${bars}</div></div>
  </div>
  <details class="mk-depth"><summary>Why these odds for ${name(seat.id)}?</summary>
    <small>Higher need means a bigger roster gap. Each pick reduces that position’s need by 65% for this team. Auto-pick odds also depend on who’s left on the board.</small>
    ${table(['Pos','Need / 100','Drafted','Rostered','Pts/start','Market depth','R'+seat.round+' history'],positions.map(p=>
      tr('<b>'+p.pos+'</b>',Math.round(100*p.score),taken[p.pos]||0,p.n,p.starts?fixed(p.avg)+' · #'+p.rank:'—',
        p.starter==null?'—':p.pos+p.required+' · '+marketNumber(p.starter),history[p.pos]||0)))}
    <small>Market depth uses the last required starter by value, including a second QB in Superflex. ${market?.latest?.asOf?esc(market.source)+' · '+esc(market.latest.asOf)+'. ':''}Round history counts past rookie picks.</small>
  </details>`;
}
function mockView(s,id){
  const dynasty=s.league==='dynasty';
  const {seats,board}=mockSetup(s);
  if(!seats.length||new Set(seats).size!==seats.length||seats.length!==offseasonOwners(s).length||seats.some(k=>!Object.hasOwn(s.rosters,k)))return empty('Draft seats unavailable.');
  const controls=seats.map((k,i)=>[k,(i+1)+' · '+museumTeam(k)]);
  return offseasonLead('Unofficial simulation · '+labels[s.league],dynasty?(s.year+1)+' rookie mock':'Redraft practice',
    (dynasty?'Each team weighs the board against its roster. Needs change as picks come in. The mock advances higher Max PF in open playoff games.':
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
        ${dynasty?`<p><b>45% board rank · 25% roster need · 15% draft history · 10% scarcity · 5% team outlook</b></p>
        <p>In Round 1, the mock draws from the top nine players left on your board. The pool grows by three each round. Higher scores improve a player’s odds. The board sets rookie value. Market prices apply to current rosters.</p>
        <p>Need compares points per start (50%), starter market depth (35%) and roster size at that position (15%) across the league. Missing data gets neutral weight. Each rookie drafted at a position cuts that team’s remaining need there by 65%.</p>
        <p>History counts up to three past picks at the position in this round, excluding the startup. Scarcity compares required starters with the next 12 prospects, counting Superflex as a second QB. Win-now teams lean toward RBs. Rebuilding teams lean toward QBs and WRs.</p>
        <p>Playoff order is provisional. Lower Max PF picks first among teams out in the same round. Ties and missing totals use alphabetical placeholders for practice.</p>`:
        '<p>Opponents draw from the highest remaining players, with more variation in later rounds. Each previous pick at that position in the same round adds 45% to its relative weight, capped at three picks. With no history the model uses board order and randomness.</p>'}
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
    const drafted=mockDrafted(order,log);
    const odds=next<0?null:mockOdds(pool,order.slice(cursor+Number(turn),next),habits,Math.random,drafted);
    const keepDepth=stage.querySelector('.mk-depth')?.open;
    const history=log.map((p,i)=>tr(order[i].slot,name(order[i].id),esc(p.player),p.pos,p.rank));
    const mine=log.flatMap((p,i)=>order[i].id===id?[order[i].slot+' · '+esc(p.player)]:[]);
    const give=options(true),get=options(false);
    const partner=get.find(([i])=>order[i].id!==order[give[0]?.[0]]?.id);
    setup.hidden=cursor>0;
    stage.innerHTML=`<section class="box jl-note">
      ${kicker(cursor+' of '+order.length+' picks · '+(id==='all'?'Spectating':name(id)))}
      <h2 tabindex="-1" id="mock-clock">${seat?seat.slot+' · '+name(seat.id)+(turn?' · Your pick':' on the clock'):'Draft complete'}</h2>
      ${seat&&habits[seat.id]?.needs?mockReadout(pool,seat,habits,drafted):
        seat?`<p>${name(seat.id)} has made ${habits[seat.id]?.n||0} archived picks. ${Object.entries(habits[seat.id]?.rounds[seat.round]||{}).map(([pos,n])=>n+' '+pos).join(' · ')||'No picks'} in round ${seat.round}.</p>`:''}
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
    if(keepDepth)stage.querySelector('.mk-depth').open=true;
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
      const drafted=mockDrafted(order,log);
      do{
        const seat=order[log.length];
        const index=action==='draft'?+button.dataset.index:mockChoice(pool,seat,habits,Math.random,drafted);
        const [player]=pool.splice(index,1);
        mockRecord(drafted,seat,player);
        log.push(player);
      }while(log.length<order.length&&(action==='end'||(action==='skip'&&order[log.length].id!==id)));
    }
    render();
    $('mock-clock').focus({preventScroll:true});
    $('mock-clock').scrollIntoView({block:'start'});
  };
}
