'use strict';

function wkPost(s){
  return postseason.seasons.find(p=>p.year===s.year&&p.league===s.league);
}
function wkLast(s){
  let w=s.through;
  const b=wkPost(s);
  if(!b)return w;
  const rows=[...b.winners,...b.losers];
  for(let i=b.firstWeek;i<=17;i++){
    const round=rows.filter(g=>g.week===i);
    if(w!==i-1||!round.length||round.some(g=>!g.winner||!Number.isFinite(g.x)||!Number.isFinite(g.y)))break;
    w=i;
  }
  return w;
}
function recapState(f,y,w,preview=false){
  const years=yearOptions(f);
  y=years.some(([v])=>v===Number(y))?Number(y):years[0][0];
  const selected=snapshots.filter(s=>inFormat(s,f)&&s.year===y);
  const last=Math.min(...selected.map(wkLast));
  const limit=preview&&last<17?last+1:last;
  w=Number.isInteger(+w)&&+w>0&&+w<=limit?+w:limit;
  return {f,y,w,years,selected,last,limit,preview};
}
function wkRound(w){
  return w===17?'Championship week':w===16?'Semifinals':w===15?'Opening round':w===14?'Regular-season finale':'Regular season';
}
function wkBox(g,id=g.a){return `#box/${g.league}/${g.year}/${g.week}/${id}`;}
function wkStar(g,id){
  const n=boxSeason(g.league,g.year)?.slots.length;
  return weekBox(g.league,g.year,g.week,id).slice(0,n||0).filter(([p])=>p!=='0').sort((a,b)=>b[1]-a[1])[0];
}
// Never expose a later winner when reconstructing a path or a preview.
function wkGames(s,w,preview=false){
  const p=wkPost(s);
  return clubGames(s.league,s.year,w).flatMap(g=>{
    if(!preview&&!g.final)return [];
    const lower=g.side==='consolation'&&p?.toilet;
    const path=g.side==='regular'?[]:p[g.side==='championship'?'winners':'losers'];
    const match=path.find(t=>t.week===w&&clubPair(g,t.a,t.b));
    const fixture={league:s.league,year:s.year,week:w,a:g.a,b:g.b,side:g.side,model:g.model,guest:g.guest,
      guestName:g.guestName,lower,place:match?.place,match:match?.match};
    if(preview)return [fixture];
    const first=match?.winner||g.winner||g.a;
    return [{...fixture,a:first,b:first===g.a?g.b:g.a,x:first===g.a?g.x:g.y,y:first===g.a?g.y:g.x,
      winner:match?.winner||g.winner,high:g.winner,margin:Math.abs(g.x-g.y)}];
  });
}
function wkKind(g){
  if(g.side==='regular')return labels[g.league];
  if(g.side==='championship')return g.place===1?'Title game':g.place?`Place ${g.place}`:wkRound(g.week);
  return g.lower?(g.place===1?'Last-place game':'Toilet bowl'):'Consolation';
}
function wkLead(st){
  const {f,y,w,selected}=st;
  const games=selected.flatMap(s=>wkGames(s,w)).sort((a,b)=>a.margin-b.margin);
  const rows=games.filter(g=>g.side!=='consolation'&&(!g.place||g.place===1));
  const g=rows[0]||games[0];
  const copy=editions.find(d=>d.year===y&&d.week===w)?.copy?.[f];
  if(copy?.headline&&copy.deck)return {...copy,url:`#${copy.path||`box/${g.league}/${y}/${w}/${g.a}`}`};
  if(!g)return {headline:'Waiting for the final.',tail:'',deck:'The next edition follows the completed games.',url:`#playoffs/${f}/${y}`};
  const url=wkBox(g),winner=owners[g.a].owner,other=owners[g.b].owner,margin=fixed(g.margin);
  const star=wkStar(g,g.a);
  const note=star?`${playerName(star[0])} led the lineup with ${fixed(star[1])}.`:'';
  if(w===17&&rows.length){
    const same=rows.length>1&&rows.every(m=>m.a===g.a);
    return {headline:same?`${winner} takes both titles.`:`${winner} takes the ${labels[g.league]} crown.`,
      tail:rows.length===1?`${margin} points in it.`:same?'The double.':`${owners[rows[1].a].owner} wins ${labels[rows[1].league]}.`,
      deck:rows.map(m=>`${labels[m.league]} · ${owners[m.a].owner} over ${owners[m.b].owner}, ${fixed(m.x)}–${fixed(m.y)}.`).join(' '),url};
  }
  if(w===14){
    for(const s of selected){
      const cut=issue(s,14).board,extra=cut.slice(5).sort((a,b)=>b.pts-a.pts)[0],sixth=cut[5];
      const field=wkPost(s)?.winners||[];
      if(extra.id!==sixth.id&&field.some(m=>m.a===extra.id||m.b===extra.id)){
        const clincher=games.find(m=>m.league===s.league&&[m.a,m.b].includes(extra.id));
        return {headline:`${owners[extra.id].owner} takes the last spot.`,tail:'Points decided it.',
          deck:`${owners[sixth.id].owner} finished sixth by record in ${labels[s.league]}. ${owners[extra.id].owner} led the teams outside the top five with ${fixed(extra.pts/100)} points and made the bracket.`,url:wkBox(clincher)};
      }
    }
  }
  if(w>14)return {headline:`${winner} moves on.`,tail:`By ${margin} points.`,
    deck:`${winner} gets past ${other} ${fixed(g.x)}–${fixed(g.y)} in ${labels[g.league]}. ${note}`,url};
  if(f==='both'&&selected.length===2){
    const d=crossReplays(crossSheet(y,w)).find(d=>d.n===w);
    if(d)return {headline:`${playerName(d.p)} played both sides.`,tail:`Ask ${owners[d.id].owner}.`,deck:`${fixed(d.x/100)} points for ${owners[d.id].owner} in ${labels[d.a.league]} and the same score against them in ${labels[d.b.league]}. Set the player to zero and both results flip.`,url:`#players/both/${d.p}`,replay:d.id};
  }
  if(!g.winner)return {headline:`${winner} and ${other} tie.`,tail:`${fixed(g.x)} apiece.`,deck:`The closest game of Week ${w} in ${labels[g.league]}. ${note}`,url};
  const drought=rows.map(m=>({m,run:w>1?issue(selected.find(s=>s.league===m.league),w-1).board.find(r=>r.id===m.a).run:0})).sort((a,b)=>a.run-b.run)[0];
  if(drought?.run<=-3&&g.margin>1){
    const {m,run}=drought;
    return {headline:`${owners[m.a].owner} snaps the streak.`,tail:`${-run} losses were enough.`,deck:`${owners[m.a].owner} beat ${owners[m.b].owner} ${fixed(m.x)}–${fixed(m.y)} in ${labels[m.league]}.`,url:wkBox(m)};
  }
  return {headline:`${winner} holds off ${other}.`,tail:`Just ${margin} points.`,
    deck:`${fixed(g.x)}–${fixed(g.y)} in the closest finish of Week ${w}. ${note}`,url};
}
function wkHeadline(lead){return `${esc(lead.headline)} <em>${esc(lead.tail)}</em>`;}
function wkUpcoming({f,y,w,selected}){
  const week=w+1;
  if(week>17)return '';
  const cards=selected.map(s=>{
    const games=wkGames(s,week,true).filter(g=>g.side!=='consolation'&&(!g.place||g.place===1));
    if(!games.length)return '';
    const berth=week===15?poBerth(wkPost(s)):null;
    return `<article class="box wk-slate">
      <h3>${badge(s.league)}</h3>
      ${games.map(g=>`<a class="wk-fixture" href="${deskLink(g)}">${name(g.a)} <i>vs</i> ${name(g.b)}</a>`).join('')}
      ${wkByes(s,week,false)}
      ${berth?`<p class="wk-cut">${berth.text}</p>`:''}
    </article>`;
  }).filter(Boolean);
  if(!cards.length)return '';
  return `<section class="wk-upcoming">
    ${section(wkRound(week),`preview/${f}/${y}/${week}`,`Week ${week} previews →`)}
    <div class="wk-slates">${cards.join('')}</div>
    ${week===15?'<p class="fine">The top five qualify by record. The highest scorer left in each league takes the sixth spot.</p>':''}
  </section>`;
}
function frontPage(f){
  const st=recapState(f,year),{y,w,selected}=st,lead=wkLead(st);
  const url=`#recaps/${f}/${y}/${w}`,bracket=`#playoffs/${f}/${y}`;
  const upcoming=wkUpcoming(st);
  // Feature the points race only during the opening round, with both slots confirmed.
  const berths=w===14&&f==='both'?selected.map(s=>poBerth(wkPost(s))):[];
  if(berths.length===2&&berths.every(b=>b&&b.winner.rank>6)){
    const ranks=['','First','Second','Third','Fourth','Fifth','Sixth','Seventh','Eighth','Ninth','Tenth','Eleventh','Twelfth'];
    const headline=berths.map(b=>ranks[b.winner.rank]+'.').join(' ');
    const deck=berths.map(({winner},i)=>`${name(winner.id)} finished ${ranks[winner.rank].toLowerCase()} in ${labels[selected[i].league]}.`).join(' ');
    return `<section class="hero wk-home wk-opening"><div class="lead">${kicker(`Jet Lag &nbsp; / &nbsp; ${y} · Week 15`)}
      <h1><a href="${bracket}">${headline} <em>Both in.</em></a></h1>
      <p>${deck} Both made the playoffs on points.</p>
      <div class="heroLinks"><a class="cta" href="${bracket}">See the bracket →</a>
      <a class="more" href="#rewind/${f}/${y}/14">Replay the race</a></div></div>${stadium()}</section>
      ${upcoming}
      <a class="box wk-latest" href="${url}">${kicker(`Jet Lag Weekly · Week ${w}`)}
        <strong>${wkHeadline(lead)}</strong><span>Read the issue →</span></a>`;
  }
  return `<section class="hero wk-home"><div class="lead">${kicker(`Jet Lag Weekly &nbsp; / &nbsp; ${y} · Week ${w}`)}
    <h1><a href="${url}">${wkHeadline(lead)}</a></h1>
    <div class="heroLinks"><a class="cta" href="${url}">Read the issue →</a>
    <a class="more" href="${bracket}">Playoffs</a></div></div>${stadium()}</section>
    ${upcoming}`;
}
function wkTools(st){
  const {f,y,w,years,limit,preview}=st;
  return `<div class="issue-tools">${formatTabs(preview?'preview':'recaps',f,`/${y}/${w}`)}
    ${choose('Season','issueYear',years,y)}${choose('Week','issueWeek',Array.from({length:limit},(_,i)=>[limit-i,`Week ${limit-i}`]),w)}
    ${preview?'':'<button id="copyRecap" class="nav-action">Copy recap</button><button id="wk-card" class="nav-action">Share card</button>'}</div><div id="shareStatus" role="status"></div>`;
}
function wkJump(st){
  const {f,y,w,limit,preview}=st,path=preview?'preview':'recaps';
  return `<div class="wk-nav">${w>1?`<a href="#${path}/${f}/${y}/${w-1}">← Week ${w-1}</a>`:''}
    <a href="#museum/${f}/yearbook/${y}">${y} yearbook</a>
    ${w<limit?`<a href="#${path}/${f}/${y}/${w+1}">Week ${w+1} →</a>`:''}</div>`;
}
function wkPlayers(g,id){
  const n=boxSeason(g.league,g.year)?.slots.length;
  return weekBox(g.league,g.year,g.week,id).slice(0,n||0).map(([p,x])=>
    `<div><span>${p==='0'?'Vacant':`<a href="#players/${g.league}/${encodeURIComponent(p)}">${esc(playerName(p))}</a>`}</span><b>${fixed(x)}</b></div>`).join('');
}
function wkMatch(g,copy){
  const {league:l,year:y,week:w,a,b,x,y:other}=g;
  let hook=esc(copy?.games?.[l]?.[a])||deskGameLine(g);
  if(g.side!=='regular'){
    const result=g.lower?(g.place===1?`${name(a)} finishes last.`:`${name(a)} takes the lower-score side of the bracket.`):
      g.place===1?`${name(a)} wins the ${g.side==='championship'?'title':'consolation final'}.`:g.place?`${name(a)} takes the placement game.`:`${name(a)} advances.`;
    hook=`${result} ${g.lower?'':hook}`;
  }
  const team=(id,score)=>`<span>${name(id)} <b>${fixed(score)}</b></span>`;
  return `<details class="wk-game"><summary>${g.side!=='regular'?`<small>${wkKind(g)}</small>`:''}
    <strong>${team(a,x)}${team(b,other)}</strong><span>${hook}</span></summary>
    <div class="wk-details"><p>Margin <b>${fixed(g.margin)}</b> · <a href="${wkBox(g)}">Full box score</a> · <a href="${deskLink(g)}">Matchup Center</a> · <a href="#compare/${a}/${b}/${l}">Rivalry</a></p>
    <div class="wk-lineups">${[a,b].map(id=>`<div><h4>${owner(id,l)}</h4>${wkPlayers(g,id)}</div>`).join('')}</div></div></details>`;
}

function wkTurn(s,w){
  const {league:l,year:y}=s;
  if(w>14)return '';
  const board=issue(s,w).board,bubble=board.slice(5).sort((a,b)=>b.pts-a.pts),[a,b]=bubble;
  const prev=w>1?issue(s,w-1).board:[];
  const gap=(r,t)=>prev.find(v=>v.id===r.id).pts-prev.find(v=>v.id===t.id).pts;
  const delta=w>1?gap(a,b):0;
  const tag=w===14?'Final points race':'Points race';
  const reviewed=w===14&&y===2026&&editions.find(e=>e.year===y&&e.week===w)?.copy;
  const note=reviewed&&l==='redraft'?
    'Ben won the matchup by 6.40. Even his best modeled lineup would have left him 14.48 points short for the season.':
    reviewed&&l==='dynasty'?'Joemass took fifth by record. Chris posted a season-best 165.22 to pass Noah on points.':
    `The top two by record are ${name(board[0].id)} and ${name(board[1].id)}. ${name(board[4].id)} sits fifth at ${wl(board[4])}.`;
  return `<article class="box">${kicker(labels[l]+' · '+tag)}
    <h3>${name(a.id)} ${a.pts===b.pts?'tied with':delta<0?'passes':'leads'} ${name(b.id)}${a.pts===b.pts?'':` by ${fixed((a.pts-b.pts)/100)}`}.</h3>
    <p>${note}</p><div class="wk-gap">${w>1?`<span>W${w-1} · ${name(delta>=0?a.id:b.id)} +${fixed(Math.abs(delta)/100)}</span> → `:''}<strong>W${w} · ${name(a.id)} +${fixed((a.pts-b.pts)/100)}</strong></div>
    <a href="#race/${l}/${y}/${w}/${a.id}">Run the scenarios →</a></article>`;
}
function wkPower(s,w){
  const model=n=>analyticsModel({...s,through:n,games:s.games.filter(([i])=>i<=n)}).rows;
  const now=model(w),prev=w>1?model(w-1):[],board=issue(s,w).board;
  return `<details class="box rewind"><summary>Standings after Week ${w} · Power rankings</summary>
    <p class="fine">The arrow shows movement in the power rankings since last week. Rankings weigh all-play results, recent form, scoring and consistency.</p>
    ${table(['#','Owner','Record','Points','Power','Move'],board.map((r,i)=>{
      const rank=now.findIndex(v=>v.id===r.id),delta=prev.findIndex(v=>v.id===r.id)-rank;
      return tr(i+1,owner(r.id,s.league),wl(r),fixed(r.pts/100),`#${rank+1}`,!prev.length||!delta?'–':`${delta>0?'↑':'↓'} ${Math.abs(delta)}`);
    }))}</details>`;
}
function wkByes(s,w,lower){
  if(w!==15)return '';
  const list=wkPost(s)?.[lower?'losers':'winners']||[];
  const ids=list.filter(g=>g.round===2&&!g.place).flatMap(g=>[!g.fromA&&g.a,!g.fromB&&g.b]).filter(Boolean);
  return ids.length?`<p class="wk-bye">First-round byes · ${ids.map(id=>owner(id,s.league)).join(' &amp; ')}</p>`:'';
}
function wkPanel(s,w,edition){
  const {league:l,year:y}=s,rows=wkGames(s,w),regular=w<=14;
  const notes=(current.notes||[]).filter(n=>n.league===l&&n.year===y&&n.week===w);
  const match=g=>wkMatch(g,edition?.copy?.both);
  const belt=regular?clubBelt(l,y).find(r=>r.week===w):null;
  return `<section class="wk-panel"><div class="wk-label">${badge(l)} <a href="#box/${l}/${y}/${w}">Box scores →</a></div>
    ${(s.adjustments||[]).some(([v])=>v===w)?review([s]):''}
    ${notes.map(n=>`<blockquote>${kicker('Commissioner’s Corner')}${esc(n.text)}<small>— ${esc(n.author)}</small></blockquote>`).join('')}
    ${wkByes(s,w,false)}${rows.filter(g=>g.side!=='consolation').map(match).join('')}
    ${!regular?`<h3>Consolation</h3>${wkByes(s,w,true)}
      ${wkPost(s)?.toilet?'<p class="fine">The lower score advances toward last place. The first team listed took that side of the bracket.</p>':''}
      ${rows.filter(g=>g.side==='consolation').map(match).join('')}`:''}
    ${belt?`<a class="wk-belt" href="#club/${l}/belt/${y}">Traveling belt · ${name(belt.winner)} ${belt.winner===belt.holder?'retains':'takes it from '+name(belt.holder)} →</a>`:''}
    ${regular?`<details class="box rewind"><summary>Weekly awards</summary><div class="wk-awards">${issue(s,w).lines.map(([label,a,b,h,body])=>
      `<a href="#box/${l}/${y}/${w}/${a}">${kicker(label)}<strong>${h}</strong><p>${body}</p></a>`).join('')}</div></details>${wkPower(s,w)}`:''}
    </section>`;
}
function wkSwap(rows){
  for(const g of rows.filter(g=>!g.lower&&g.x>g.y).sort((a,b)=>a.margin-b.margin)){
    const slots=boxSeason(g.league,g.year)?.slots,bench=weekBox(g.league,g.year,g.week,g.b);
    if(!slots||bench.length<=slots.length)continue;
    const {starters,swap}=bxAnalyze(slots,bench);
    if(bxPoints(starters)!==g.y||!swap||swap.gain<=Math.round(g.margin*100))continue;
    return {g,swap};
  }
}
function wkHindsight(rows){
  const flip=wkSwap(rows);
  if(!flip){
    const g=rows.slice().sort((a,b)=>a.margin-b.margin)[0];
    if(!g)return '';
    return `<aside class="wk-what">${kicker('Closest finish · '+labels[g.league])}<h2>${name(g.a)} ${fixed(g.x)}<br>${name(g.b)} ${fixed(g.y)}</h2><a href="${wkBox(g)}">See both lineups →</a></aside>`;
  }
  const {g,swap:{add,drop,gain}}=flip;
  return `<aside class="wk-what">${kicker('One substitution · '+labels[g.league])}<h2>Could ${name(g.b)} have beaten ${name(g.a)}?</h2>
    <p>Try ${esc(playerName(add.id))} in place of ${esc(playerName(drop.id))}.</p>
    <label><input type="checkbox" id="wk-try"> Make the swap <b>+${fixed(gain/100)}</b></label>
    <div class="wk-result" aria-live="polite">${name(g.b)} <strong id="wk-sum" data-before="${fixed(g.y)}" data-after="${fixed(g.y+gain/100)}">${fixed(g.y)}</strong> · ${name(g.a)} ${fixed(g.x)}</div>
    <small>Hindsight only. Slots can move. Reserves and current position rules may differ from kickoff eligibility.</small></aside>`;
}
function wkColumns(st,rows){
  const {selected,y,w}=st;
  const returns=[],benches=[],rome=[];
  for(const s of selected){
    const l=s.league,slots=boxSeason(l,y)?.slots||[];

    for(const g of rows.filter(g=>g.league===l)){
      for(const id of [g.a,g.b]){
        const team=weekBox(l,y,w,id);
        for(const [i,[p,v]] of team.entries()){
          if(p==='0')continue;
          const start=i<slots.length;
          if(p==='11620')rome.push(`${labels[l]} · ${name(id)} ${start?'started':'benched'} him for <b>${fixed(v)}</b>.`);
          if(!start&&g.high===id)benches.push({g,id,p,v});
        }
      }
    }
  }
  for(const {league:l} of selected){
    for(const t of officeReturns(l,y,w)){
      const g=rows.find(g=>g.league===l&&clubPair(g,t.owner,t.from));
      const tx=officeData(l,t.tradeYear)?.moves.find(m=>m.id===t.trade);
      if(g&&tx)returns.push({p:t.pid,v:t.points,tx,id:t.owner,rival:t.from,g,tradeYear:t.tradeYear});
    }
  }
  const col=(label,h,body,url,action)=>`<article>${kicker(label)}<h3>${h}</h3><p>${body}</p><a href="${url}">${action} →</a></article>`;
  const best=returns.sort((a,b)=>b.v-a.v)[0],bench=benches.sort((a,b)=>b.v-a.v)[0];
  const wire=selected.flatMap(s=>officePickups(s.league,y,w).map(r=>({...r,l:s.league}))).sort((a,b)=>b.points-a.points);
  const pickup=wire.find(r=>r.week===w)||wire[0];
  const columns=[];
  if(best){
    const {p,v,tx,id,rival,g}=best;
    const pick=snapshots.find(s=>s.year===best.tradeYear&&s.league===g.league)?.trades.find(t=>t.id===tx.id)?.got[rival];
    const round=pick?.length===1&&Array.isArray(pick[0])?pick[0][1]:0;
    const price=round?` for a ${pick[0][0]} ${['','first','second','third','fourth','fifth','sixth'][round]||round+'th'}-round pick`:'';
    columns.push(col('Return to Sender',`${esc(playerName(p))} · ${fixed(v)}`,`${name(rival)} traded him to ${name(id)}${price} on ${day(tx.date)}. This week he faced his old team in ${labels[g.league]}. The margin was ${fixed(g.margin)}.`,`#assets/${g.league}/tree/${tx.id}`,'Trace the deal'));
  }
  if(rome.length)columns.push(col('Rome Watch','Breakout year?',rome.join(' '),'#players/both/11620','Odunze’s game log'));
  if(pickup){
    const matches=wire.filter(r=>r.pid===pickup.pid&&r.points===pickup.points&&r.week===pickup.week);
    const text=matches.map(t=>`${name(t.owner)} added him in ${labels[t.l]} on ${day(t.date)}${t.bid!=null?` for ${t.bid}`:''}.`).join(' ');
    columns.push(col('Off the wire',`${esc(playerName(pickup.pid))} · ${fixed(pickup.points)}`,text+(matches.length===2?' Both started him.':' He made the starting lineup.'),`#office/${pickup.l}/wire/${y}/${pickup.owner}`,'See pickups'));
  }
  if(columns.length<3&&bench)columns.push(col('Survived the bench',`${esc(playerName(bench.p))} · ${fixed(bench.v)}`,`${name(bench.id)} left that score out of the lineup and still won by ${fixed(bench.g.margin)} in ${labels[bench.g.league]}.`,wkBox(bench.g),'Check the bench'));
  return columns.length?`<div class="wk-columns">${columns.join('')}</div>`:'';
}

function wkScouting(s,g){
  const {a,b,year:y,week:w,league:l}=g;
  const past=pair(a,b,l).filter(r=>r.year<y||r.year===y&&r.week<w);
  const meeting=past.filter(r=>r.year===y).sort((a,b)=>b.week-a.week)[0];
  const sides={w:0,l:0,t:0},field={w:0,l:0,t:0},scores=[];
  for(const r of past)sides[r.x===r.y?'t':r.x>r.y?'w':'l']++;
  for(let i=1;i<w&&i<=s.through;i++){
    const score=id=>{
      const t=s.games.find(([k,p,q])=>k===i&&(id===p||id===q));
      return t[1]===id?t[3]:t[4];
    };
    const x=score(a),y=score(b);
    field[x===y?'t':x>y?'w':'l']++;
    scores.push([x,y]);
  }
  return {meeting,sides,field,scores};
}
function wkPreviewGame(s,g,short){
  const {a,b,league:l,year:y,week:w}=g;
  const {meeting,sides,field,scores}=wkScouting(s,g);
  const next=wkPost(s)?.[g.side==='championship'?'winners':'losers']?.find(m=>m.fromA==='W'+g.match||m.fromB==='W'+g.match);
  const bye=next?.fromA&&!next.fromB?next.b:next?.fromB&&!next.fromA?next.a:null;
  return `<article class="wk-scout">${kicker(wkKind(g)+(bye?' · '+(g.lower?'Lower score':'Winner')+' faces '+name(bye):''))}
    <h3>${name(a)} <i>vs</i> ${name(b)}</h3>
    ${meeting?`<p>Week ${meeting.week} · ${name(a)} ${fixed(meeting.x)}, ${name(b)} ${fixed(meeting.y)}</p>`:'<p>First meeting this season.</p>'}
    ${scores.length?`<div class="wk-bars" role="img" aria-label="${name(a)} vs ${name(b)}, weekly scores ${wl(field)}">${scores.map(([x,y],i)=>`<i class="${x===y?'even':x>y?'ahead':'back'}" title="Week ${i+1} · ${fixed(x)} – ${fixed(y)}"></i>`).join('')}</div>
      <p class="wk-key"><b>${name(a)}</b> ${wl(field)} <b>${name(b)}</b><small>Weekly scores head to head · through W${scores.length}</small></p>`:''}
    <p><a href="${deskLink(g)}">Open Matchup Center ↗</a></p>
    ${short?'':`<p>Regular-season series · ${name(a)} ${wl(sides)}</p>
      ${g.model?`<p>Model pick · <b>${name(g.model)}</b>${g.guest?` &nbsp; ${esc(g.guestName)} picks ${name(g.guest)}`:''}</p>`:''}
      <div class="wk-actions"><a href="#compare/${a}/${b}/${l}">Full history and career radar</a></div>`}</article>`;
}
function wkPreview(st,w,short){
  const {selected,y,f}=st;
  if(w>17)return `${section('Season wrap',`museum/${f}/yearbook/${y}`,'Open yearbook →')}
    <div class="jumpLinks"><a href="#club/${f}/awards/${y}">Vote for season awards</a><a href="#museum/${f}/trophies">Trophy case</a><a href="#office/${f}/review/${y}">Look back at the deals</a></div>`;
  const list=selected.map(s=>({s,fixtures:wkGames(s,w,true)}));
  const all=list.flatMap(t=>t.fixtures);
  if(!all.length)return empty('Matchups are waiting for the next confirmed schedule.');
  const feature=all.find(g=>g.side!=='consolation'&&!g.place)||all[0];
  return `<section class="wk-preview">${short?section(`Next up · Week ${w}`,`preview/${f}/${y}/${w}`,'All previews →'):''}
    <div class="wk-split">${list.map(({s,fixtures})=>{
      const title=fixtures.filter(g=>g.side!=='consolation'&&(!g.place||g.place===1));
      const other=fixtures.filter(g=>!title.includes(g));
      return `<section class="wk-panel"><div class="wk-label">${badge(s.league)}<a href="#club/${s.league}/picks/${y}/${w}">Pick ’em →</a></div>
      ${wkByes(s,w,false)}${(short?title.slice(0,2):title).map(g=>wkPreviewGame(s,g,short)).join('')}
      ${short||!other.length?'':`<h3>Placement &amp; consolation</h3>${wkByes(s,w,true)}
        ${other.map(g=>wkPreviewGame(s,g,false)).join('')}`}</section>`;
    }).join('')}</div>
    <div class="wk-question">${kicker('For the group chat')}<h3>${name(feature.a)} or ${name(feature.b)}. Who scores more in Week ${w}?</h3>
    <a href="#club/${f}/picks/${y}/${w}">Pick the games →</a></div></section>`;
}
function previewView(f,y,w){
  const st=recapState(f,y,w,true);
  return title(`${st.y} · ${wkRound(st.w)}`,`Week ${st.w} preview`,'Each bar shows who would have won that week, even when the teams played someone else.')+
    wkTools(st)+`<div class="jumpLinks">${st.w<=st.last?`<a href="#recaps/${f}/${st.y}/${st.w}">Read the recap →</a>`:''}
      <a href="#cross/both/${st.y}/${st.w}">My week</a>${st.selected.length===2?`<a href="#double/both/${st.y}/${st.w}">Doubleheader</a>`:''}<a href="#club/${f}/picks/${st.y}/${st.w}">Pick ’em</a><a href="#playoffs/${f}/${st.y}">Bracket</a></div>`+
    wkPreview(st,st.w,false)+wkJump(st);
}
function wkReceipts(rows){
  const picks=rows.filter(g=>g.model&&g.high),guest=rows.filter(g=>g.guest&&g.high);
  const sample=picks[0]||guest[0];
  if(!sample)return '';
  const miss=picks.find(g=>g.model!==g.high);
  const grades=[];
  if(picks.length)grades.push(`Model · ${picks.filter(g=>g.model===g.high).length} of ${picks.length} correct`);
  for(const author of new Set(guest.map(g=>g.guestName))){
    const calls=guest.filter(g=>g.guestName===author);
    grades.push(`${esc(author)} · ${calls.filter(g=>g.guest===g.high).length} of ${calls.length} correct`);
  }
  return `<div class="wk-receipts">${kicker('The Receipts')}<h3>${grades.join(' &nbsp; / &nbsp; ')}</h3>
    ${miss?`<p>${name(miss.high)} outscored the model’s pick, ${name(miss.model)}, by ${fixed(miss.margin)} in ${labels[miss.league]}.</p>`:''}
    <a href="#club/both/picks/${sample.year}/${sample.week}">Check the calls →</a></div>`;
}
function recapsView(f,seasonYear,week){
  const st=recapState(f,seasonYear,week),{y,w,selected}=st;
  const edition=editions.find(d=>d.year===y&&d.week===w);
  const lead=wkLead(st),rows=selected.flatMap(s=>wkGames(s,w));
  const replay=lead.replay?doubleReplay(y,w,lead.replay):'';
  const stamp=edition?.revised?`Revised ${day(edition.revised)}`:edition?.published?day(edition.published):'From the archive';
  return `<article class="wk-issue"><div class="wk-mast"><b>JET LAG <i>WEEKLY</i></b><span>${stamp}</span></div>
    ${wkTools(st)}
    <div class="wk-cover"><div>${kicker(`${y} · Week ${w} &nbsp; / &nbsp; ${wkRound(w)}`)}
      <h1>${wkHeadline(lead)}</h1><p>${esc(lead.deck)}</p>${lead.detail?`<p>${esc(lead.detail)}</p>`:''}
      <div class="wk-actions"><a href="${esc(lead.url)}">${lead.replay?'Player log':'Box score'} →</a>
      ${w<=14?`<a href="#cross/both/${y}/${w}">Find my week →</a>`:`<a href="#cross/both/${y}/${w}">My week →</a><a href="#playoffs/${f}/${y}">See bracket →</a>`}
      ${w<17?`<a href="#preview/${f}/${y}/${w+1}">Week ${w+1} preview →</a>`:''}</div></div>
      ${replay||wkHindsight(rows)}</div>
    ${wkReceipts(rows)}${deskPreseason(st)}
    ${w<=14?`<section>${section('The sixth spot',`race/${f}/${y}/${w}`,'Playoff odds →')}
      <p class="fine">Five qualify by record. The highest-scoring team outside that group gets the last spot.${w>1?' Gaps compare the same two contenders across both weeks.':''}</p>
      <div class="wk-race">${selected.map(s=>wkTurn(s,w)).join('')}</div></section>`:''}
    ${wkColumns(st,rows)}${wkArchive(st)}${deskReports(st,rows)}
    ${section('Around the league'+(selected.length>1?'s':''),`preview/${f}/${y}/${w}`,'Pregame preview →')}
    <p class="fine">Open any game for both starting lineups and the final margin.</p>
    <div class="wk-split">${selected.map(s=>wkPanel(s,w,edition)).join('')}</div>
    ${wkPreview(st,w+1,true)}${wkJump(st)}</article>`;
}
function bindPreview(f){
  if(!$('issueYear'))return;
  $('issueYear').onchange=$('issueWeek').onchange=()=>{location.hash=`preview/${f}/${$('issueYear').value}/${$('issueWeek').value}`;};
}
function wkShare(st,lead){
  const {f,y,w}=st;
  return `Jet Lag Weekly · ${y} W${w}\n${lead.headline} ${lead.tail||''}\n${lead.deck}\n\nhttps://bgriff26.github.io/jetLagSpreadsheet/#recaps/${f}/${y}/${w}`;
}
function wkSave(st,lead){
  const canvas=document.createElement('canvas');
  canvas.width=1080;canvas.height=1350;
  const ctx=canvas.getContext('2d');
  const {f,y,w,selected}=st;
  const ink='#091d38',gold='#ffcf42';
  function label(v,x,y,font,color='#fff',align='left'){
    ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(v,x,y,936);
  }
  ctx.fillStyle=ink;ctx.fillRect(0,0,1080,1350);
  ctx.fillStyle=gold;ctx.fillRect(72,152,936,6);
  label('JET LAG WEEKLY',72,110,'italic 900 56px Arial');
  label(`${y}   /   W${w}`,1008,106,'700 34px Arial',gold,'right');
  let top=248;
  for(const [text,color] of [[lead.headline,'#fff'],[lead.tail||'',gold]]){
    let line='';
    const font='italic bold 74px Georgia';
    ctx.font=font;
    for(const word of text.split(' ')){
      if(line&&ctx.measureText(line+' '+word).width>930){label(line,72,top,font,color);line='';top+=84;}
      line=(line+' '+word).trim();
    }
    if(line){label(line,72,top,font,color);top+=84;}
  }
  const count=selected.reduce((n,s)=>n+wkGames(s,w).length+1,0);
  const step=Math.min(78,(1224-top)/count);
  for(const s of selected){
    label(labels[s.league].toUpperCase(),72,top,'bold 30px Arial',gold);
    top+=step;
    for(const g of wkGames(s,w)){
      const font=`bold ${Math.min(39,Math.floor(step*.72))}px Arial`;
      label(owners[g.a].owner,72,top,font);
      label(fixed(g.x)+'   –   '+fixed(g.y),540,top,font,'white','center');
      label(owners[g.b].owner,1008,top,font,'#c3d6ee','right');
      top+=step;
    }
  }
  label('THIS LEAGUE.   /   JET LAG FOOTBALL',72,1284,'bold 28px Arial',gold);
  wkOpenCard(canvas.toDataURL('image/png'),`Jet-Lag-Weekly-${y}-W${w}-${f}.png`,`Jet Lag Weekly · ${y} Week ${w} scores`);
}
function bindRecaps(f,seasonYear,week){
  const st=recapState(f,seasonYear,week),{y,w}=st;
  if(!$('issueYear'))return;
  const lead=wkLead(st);
  if(lead.replay)bindDoubleReplay(y,w,lead.replay);
  if($('wk-try'))$('wk-try').onchange=e=>{
    const score=$('wk-sum');
    score.textContent=e.target.checked?score.dataset.after:score.dataset.before;
  };
  $('issueYear').onchange=$('issueWeek').onchange=()=>{location.hash=`recaps/${f}/${$('issueYear').value}/${$('issueWeek').value}`;};
  $('wk-card').onclick=()=>wkSave(st,lead);
  $('copyRecap').onclick=async()=>{
    const text=wkShare(st,lead),status=$('shareStatus');
    try{
      await navigator.clipboard.writeText(text);
      status.textContent='Recap copied with a link to this edition.';
    }catch{
      status.innerHTML='<label>Copy this recap<textarea readonly rows="7"></textarea></label>';
      const field=status.querySelector('textarea');
      field.value=text;field.select();
    }
  };
}

// A postseason report can show an upcoming opponent without projecting a winner.
function wkOwnerPost({sheet,r,years},w,last){
  const y=sheet.y,limit=Math.min(17,last+1);
  const ownersMenu=sheet.people.map(t=>[t.id,owners[t.id].owner]);
  const controls=`<div class="cr-filters">${choose('Owner','cr-owner',ownersMenu,r.id)}${choose('Season','cr-year',years,y)}
    ${choose('Week','cr-week',Array.from({length:limit},(_,i)=>[limit-i,'Week '+(limit-i)+(limit-i>last?' preview':'')]),w)}</div>`;
  const report=t=>{
    const s=t.s,id=r.id,l=s.league,b=wkPost(s);
    if(!b)return '';
    const games=wkGames(s,w,w>last),game=games.find(g=>g.a===id||g.b===id);
    const next=w<17?wkGames(s,w+1,true).find(g=>g.a===id||g.b===id):null;
    const bye=w===15&&[...b.winners,...b.losers].find(g=>g.round===2&&(!g.fromA&&g.a===id||!g.fromB&&g.b===id));
    const opponent=g=>g.a===id?g.b:g.a;
    const intro=`<div class="wk-label">${badge(l)}<a href="#playoffs/${l}/${y}">See bracket →</a></div>`;
    let content;
    if(game){
      content=w>last?wkPreviewGame(s,game,false):wkMatch(game);
    }else{
      const path=bye?.fromA||bye?.fromB;
      const opening=path&&[...b.winners,...b.losers].find(g=>g.match===Number(path.slice(1))&&b.winners.includes(bye)===b.winners.includes(g));
      content=`<article class="wk-scout"><h3>${bye?'First-round bye':'No scheduled game'}</h3>
      ${opening?`<p>Week 16 brings the ${b.losers.includes(bye)?'lower':'higher'} scorer of ${name(opening.a)} vs ${name(opening.b)}.</p>`:''}</article>`;
    }
    return `<section class="wk-panel">${intro}${content}
      ${w<=last&&next?`<p class="wk-bye">Next · ${name(opponent(next))} in Week ${w+1}</p>`:''}</section>`;
  };
  return `<div class="cr-page"><div class="cr-intro">${title(`${y} · Week ${w}${w>last?' preview':''}`,'My week')}${controls}</div>
    <div class="cr-head"><div>${kicker(wkRound(w))}<h2>${name(r.id)}</h2></div>${stat('Regular season',wl(r))}${r.rank?stat('Jet Lag rank','#'+r.rank):''}</div>
    <div class="wk-split">${r.teams.map(report).join('')}</div>
    <div class="wk-nav"><a href="#${w>last?'preview':'recaps'}/both/${y}/${w}">All games →</a>
    <a href="#cross/both/${y}/14/${r.id}">Regular-season report →</a><a href="#museum/both/cards/${y}/${r.id}">Owner card →</a></div></div>`;
}
function wkOpenCard(data,filename,label){
  const dialog=document.createElement('dialog');
  dialog.className='wk-dialog';
  dialog.setAttribute('aria-label',label);
  dialog.innerHTML='<div><a>Download PNG ↓</a><button>Close</button></div><img><p>On a phone, press and hold the image to save or share it.</p>';
  const img=dialog.querySelector('img'),a=dialog.querySelector('a');
  img.src=data;img.alt=label;a.href=data;a.download=filename;
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  $('content').append(dialog);
  dialog.showModal();
}
