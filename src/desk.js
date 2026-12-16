'use strict';

// Compare two scheduled opponents against the same earlier NFL weeks.
function deskIn(g,id){return g.a===id||g.b===id;}
function deskOther(g,id){return g.a===id?g.b:g.a;}
function deskLink(g,id=g.a){return `#match/${g.league}/${g.year}/${g.week}/${id}`;}
function deskTheme(id){
  const {field,trim,ink}=museumPalette(id);
  return `--team:${field};--stripe:${trim};--deep:${ink}`;
}
function deskDoubles(st){
  const {selected,w}=st;
  if(selected.length!==2)return [];
  const fixtures=selected.map(s=>({s,games:wkGames(s,w,true)}));
  const choices=active.flatMap(({id})=>{
    const legs=fixtures.map(({s,games})=>{
      const g=games.find(g=>deskIn(g,id));
      if(!g)return null;
      const opponent=deskOther(g,id);
      const byWeek=new Map();
      for(const [i,a,b,x,y] of s.games){
        if(i>=w||i>s.through||i>14)continue;
        if(!byWeek.has(i))byWeek.set(i,new Map());
        byWeek.get(i).set(a,{v:x,vs:b});
        byWeek.get(i).set(b,{v:y,vs:a});
      }
      return {g,opponent,byWeek};
    });
    if(legs.some(t=>!t))return [];
    const log=[];
    for(let week=1;week<Math.min(w,15);week++){
      const games=legs.map(({g,opponent,byWeek})=>{
        const data=byWeek.get(week),home=data?.get(id),away=data?.get(opponent);
        if(!home||!away)return null;
        const margin=(Math.round(home.v*100)-Math.round(away.v*100))/100;
        return {id,opponent,l:g.league,y:g.year,week,home,away,margin,result:margin>0?'W':margin<0?'L':'T'};
      });
      if(games.includes(null))continue;
      const wins=games.filter(t=>t.margin>0).length;
      log.push({week,games,kind:games.some(t=>!t.margin)?'tie':['loss','split','sweep'][wins]});
    }
    const totals={sweep:0,split:0,loss:0,tie:0};
    for(const t of log)totals[t.kind]++;
    const titleGames=legs.filter(({g})=>g.side==='championship'&&(!g.place||g.place===1)).length;
    return [{id,legs,log,totals,titleGames}];
  });
  return choices.sort((a,b)=>b.titleGames-a.titleGames||a.totals.loss-b.totals.loss||b.totals.sweep-a.totals.sweep||a.id.localeCompare(b.id));
}
function deskPairText(t){
  return t.legs.map(({g,opponent})=>`${name(opponent)} in ${labels[g.league]}`).join(' and ');
}
function deskDoubleStory(t){
  const {log,totals,id}=t,n=log.length;
  const sweeps=log.filter(r=>r.kind==='sweep').map(t=>t.week);
  const losses=log.filter(r=>r.kind==='loss').map(t=>t.week);
  if(sweeps.length>=3&&sweeps.at(-1)-sweeps[0]===sweeps.length-1)
    return `${name(id)} sweeps ${sweeps.length} straight, from Week ${sweeps[0]} to Week ${sweeps.at(-1)}.`;
  if(losses.length===1&&n>2)return `Only Week ${losses[0]} leaves ${name(id)} with two losses.`;
  if(totals.sweep===1)return `Week ${sweeps[0]} gives ${name(id)} the only sweep.`;
  if(!totals.loss&&n>1)return `${name(id)} avoids a double loss in all ${n} replays.`;
  return `${name(id)} ${totals.sweep?'wins both in '+totals.sweep+' of '+n+' replays':'can’t find a sweep in '+n+(n===1?' replay':' replays')}.`;
}
function deskDoubleDetail(t,r){
  const verdict={sweep:'A sweep',split:'A split',loss:'Two losses',tie:'Tied score'};
  return `<div class="ds-verdict">${kicker('Week '+r.week+' replay')}<h2>${verdict[r.kind]}</h2>
    ${r.games.map(v=>`<p>${labels[v.l]} <b>${signed(v.margin)}</b></p>`).join('')}</div>`+
  r.games.map(({id,opponent,l,y,week,home,away})=>{
    const side=(k,s)=>`<a href="#box/${l}/${y}/${week}/${k}"><span>${name(k)}</span><b>${fixed(s.v)}</b></a>`;
    return `<div class="ds-pair">${kicker(labels[l]+' · W'+week)}${side(id,home)}${side(opponent,away)}
      <small>${home.vs===opponent?'Actual head-to-head game':`Actual opponents · ${name(home.vs)} &amp; ${name(away.vs)}`}</small></div>`;
  }).join('');
}
function deskDoubleState(y,w,id){
  const st=recapState('both',y,w,true),list=deskDoubles(st);
  return {st,list,t:list.find(v=>v.id===id)||list[0]};
}
function doubleView(f,y,w,id){
  const {st,list,t}=deskDoubleState(y,w,id);
  const choices=list.map(v=>[v.id,owners[v.id].owner+(st.w>14&&v.titleGames<2?' · Includes placement or consolation':'')]);
  const tools=`<div class="ds-tools">${choose('Season','ds-year',st.years,st.y)}${choose('Matchup week','ds-week',Array.from({length:st.limit},(_,i)=>[st.limit-i,'Week '+(st.limit-i)]),st.w)}
    ${t?choose('Playing in both','ds-id',choices,t.id):''}</div>`;
  const intro=`<div class="ds-top">${title(`${st.y} · Week ${st.w} · ${wkRound(st.w)}`,'Doubleheader')}${tools}</div>`;
  const back=`<div class="jumpLinks"><a href="#preview/both/${st.y}/${st.w}">All previews</a><a href="#playoffs/both/${st.y}">Brackets</a>${st.w<=st.last?`<a href="#recaps/both/${st.y}/${st.w}">Week ${st.w} results</a>`:''}</div>`;
  if(!t)return intro+empty(st.selected.length<2?'Only one league has weekly scores here. Choose a season from 2023 on.':'No owner has two confirmed games for this week. Try another week.')+back;
  const {log,totals,legs}=t;
  const notice=valid(id)&&id!==t.id?`<p class="strip">${name(id)} doesn’t have two games this week. Showing ${name(t.id)}.</p>`:'';
  const lead=`<section class="ds-cover" style="${deskTheme(t.id)}"><div>${kicker(`Week ${st.w} opponents`)}
    <h2>${log.length?deskDoubleStory(t):name(t.id)+' plays twice.'}</h2>
    <p>Match ${name(t.id)} against ${deskPairText(t)} using both leagues’ scores from the same week.</p></div>
    <div class="ds-count">${[['sweep','Won both'],['split','Split'],['loss','Lost both'],...(totals.tie?[['tie','With ties']]:[])].map(([k,label])=>`<div><b>${totals[k]}</b>${label}</div>`).join('')}</div></section>`;
  const links=`<div class="ds-vs">${legs.map(({g,opponent})=>`<a href="${deskLink(g,t.id)}" style="${deskTheme(opponent)}"><span>${g.side==='regular'?labels[g.league]:labels[g.league]+' · '+wkKind(g)}</span><b>${name(t.id)} vs ${name(opponent)}</b><span>Matchup Center ↗</span></a>`).join('')}</div>`;
  if(!log.length)return intro+notice+lead+links+empty('No earlier regular-season scores yet. Replays start in Week 2.')+back;
  const focus=log.find(r=>totals.loss===1&&r.kind==='loss')||log.find(r=>r.kind==='sweep')||log.at(-1);
  const rail=legs.map(({g,opponent},i)=>`<strong>${labels[g.league]} <small>vs ${name(opponent)}</small></strong>`+
    log.map(r=>{
      const v=r.games[i];
      return `<button class="ds-${v.result}" data-ds-week="${r.week}" aria-pressed="${r===focus}" aria-label="Week ${r.week} ${labels[v.l]} · ${name(t.id)} ${fixed(v.home.v)}, ${name(opponent)} ${fixed(v.away.v)}">${v.result}</button>`;
    }).join('')).join('');
  return intro+notice+lead+links+`<section class="box ds-board">
    <div class="ds-scroll"><div class="ds-rail" style="--n:${log.length}"><span>Week</span>${log.map(r=>`<b>${r.week}</b>`).join('')}${rail}</div></div>
    <p class="fine">Choose a week to compare the margins. W means the higher score, even in the toilet bowl. These are historical comparisons, not forecasts.</p>
    <div id="ds-detail" aria-live="polite">${deskDoubleDetail(t,focus)}</div>
    <small>Select a score to open the original box score. Replays stop before kickoff and use regular-season weeks only.</small></section>`+back;
}
function bindDouble(f,y,w,id){
  const a=$('ds-year'),b=$('ds-week'),c=$('ds-id');
  if(!a||!b)return;
  const change=()=>{location.hash=`double/both/${a.value}/${b.value}/${c?.value||''}`;};
  a.onchange=b.onchange=change;
  if(c)c.onchange=change;
  const target=$('ds-detail');
  if(!target)return;
  const {t}=deskDoubleState(y,w,id);
  const buttons=document.querySelectorAll('[data-ds-week]');
  for(const btn of buttons)btn.onclick=()=>{
    const r=t.log.find(r=>r.week===+btn.dataset.dsWeek);
    if(!r)return;
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.dsWeek===btn.dataset.dsWeek));
    target.innerHTML=deskDoubleDetail(t,r);
  };
}

// Report only on evidence available by the end of each issue.
function deskReport(s,w){
  const model=n=>analyticsModel({...s,through:n,games:s.games.filter(([i])=>i<=n)}).rows;
  const now=model(w),prior=w>1?model(w-1):[];
  return now.map((r,i)=>{
    const old=prior.findIndex(t=>t.id===r.id);
    return {...r,league:s.league,rank:i+1,old:old+1,change:old<0?0:old-i};
  });
}
function deskField(board){
  const bubble=board.slice(5).sort((a,b)=>b.pts-a.pts);
  return board.slice(0,5).concat(bubble[0]).map(r=>r.id);
}
function deskPain(st,rows){
  const losses=[];
  for(const g of rows){
    if(g.lower||g.x<=g.y)continue;
    const scores=rows.filter(m=>m.league===g.league).flatMap(m=>[m.x,m.y]);
    const beat=scores.filter(v=>v<g.y).length,n=scores.length-1;
    const flip=wkSwap([g]);
    // Half for opponents beaten, a quarter each for a close finish and a possible bench flip.
    const pain=50*beat/n+25*Math.max(0,1-g.margin/10)+(flip?25:0);
    losses.push({g,pain,beat,n,flip});
  }
  return losses.sort((a,b)=>b.pain-a.pain||a.g.margin-b.g.margin);
}
function deskButterfly(st,losses){
  const {w}=st;
  if(w>14)return;
  const cases=[];
  // A midseason bench decision can still be the difference at the final cut.
  for(let i=w;i>0;i--){
    const slate=i===w?losses:deskPain(st,st.selected.flatMap(s=>wkGames(s,i)));
    for(const {flip} of slate){
      if(!flip)continue;
      const {g,swap}=flip,l=g.league;
      const s=st.selected.find(t=>t.league===l);
      const before=issue(s,w).board;
      const edited=s.games.map(row=>{
        if(row[0]!==g.week||!row.slice(1,3).includes(g.b))return row;
        const v=row.slice();
        v[v[1]===g.b?3:4]=(Math.round(g.y*100)+swap.gain)/100;
        return v;
      });
      const after=issue({...s,games:edited},w).board;
      const first=deskField(before),second=deskField(after);
      const inside=second.find(id=>!first.includes(id)),outside=first.find(id=>!second.includes(id));
      const pos=board=>board.findIndex(t=>t.id===g.b)+1;
      const description=inside?`${name(inside)} takes ${name(outside)}’s spot in the six.`:
        first[5]!==second[5]?`${name(second[5])} takes the points berth instead of ${name(first[5])}.`:
        pos(before)!==pos(after)?`${name(g.b)} moves from #${pos(before)} to #${pos(after)}. The same six stay in.`:
        `The same six stay in. ${name(g.b)} would finish the week ${wl(after.find(r=>r.id===g.b))}.`;
      cases.push({g,swap,description,impact:inside?3:first[5]!==second[5]?2:pos(before)!==pos(after)?1:0});
    }
    if(cases.some(t=>t.impact===3))break;
  }
  return cases.sort((a,b)=>b.impact-a.impact)[0];
}
function deskReports(st,rows){
  const {y,w,selected,f}=st,cards=[],columns=[];
  const card=(label,league,headline,body,link,text)=>{
    columns.push(label);
    cards.push(`<article>${kicker(label+(league?' · '+labels[league]:''))}
    <h3>${headline}</h3><p>${body}</p><a href="${link}">${text} ↗</a></article>`);
  };
  const losses=deskPain(st,rows),change=deskButterfly(st,losses);
  if(change){
    const {g,swap,description}=change;
    card('Butterfly Effect',g.league,`A Week ${g.week} start ${change.impact===3?'changes the field':'changes '+name(g.b)+'’s record'}.`,
      `If ${name(g.b)} had started ${esc(playerName(swap.add.id))} over ${esc(playerName(swap.drop.id))}, the loss to ${name(g.a)} becomes a ${fixed(swap.gain/100-g.margin)}-point win. ${description} That’s the Week ${w} field with all other scores fixed.`,
      wkBox(g,g.b),'Check the original lineup');
  }
  const next=w<17&&f==='both'?deskDoubles({...st,w:w+1})[0]:null;
  if(next?.log.length)card('Doubleheader · Week '+(w+1),null,deskDoubleStory(next),
    `Replay the games against ${deskPairText(next)}. ${next.totals.sweep} sweep${next.totals.sweep===1?'':'s'}, ${next.totals.split} split${next.totals.split===1?'':'s'} and ${next.totals.loss} double loss${next.totals.loss===1?'':'es'}${next.totals.tie?`, plus ${next.totals.tie} with a tie`:''}.`,
    `#double/both/${y}/${w+1}/${next.id}`,'Play both games');
  if(losses.length){
    const {g,pain,beat,n,flip}=losses[0];
    const alt=flip?` Starting ${esc(playerName(flip.swap.add.id))} instead of ${esc(playerName(flip.swap.drop.id))} could have flipped it.`:'';
    card('Pain Index',g.league,`${name(g.b)} · ${pain.toFixed(1)} / 100`,
      `${fixed(g.y)} beats ${beat} of ${n} other scores. ${name(g.a)} won by ${fixed(g.margin)}.${alt}`,
      wkBox(g,g.b),'Check the lineup');
  }
  if(w<=14){
    const all=selected.flatMap(s=>deskReport(s,w));
    const fraud=all.filter(r=>r.w>r.l&&r.luck>=1).sort((a,b)=>b.luck-a.luck)[0];
    if(fraud)card('Fraud Watch',fraud.league,`${name(fraud.id)} is ${wl(fraud)}. How safe is that?`,
      `Against the full field, those weekly scores add up to ${fixed(fraud.expected)} expected wins. The schedule has been worth ${signed(fraud.luck)} wins.`,
      `#analytics/${fraud.league}/luck/${y}/${fraud.id}`,'Compare expected wins');
    const jump=all.slice().sort((a,b)=>b.change-a.change),up=jump[0],down=jump.at(-1);
    if(up?.change>0&&down?.change<0){
      const side=r=>`${name(r.id)} in ${labels[r.league]} went from #${r.old} to #${r.rank} after scoring ${fixed(r.scores.at(-1).score)}.`;
      card('Stock Up / Stock Down',null,`${name(up.id)} ↑ ${up.change} · ${name(down.id)} ↓ ${-down.change}`,
        `${side(up)} ${side(down)}`,`#rewind/${up.league}/${y}/${w}/${up.id}`,'Rewind the rankings');
    }
  }
  const rematches=rows.flatMap(g=>{
    if(!g.high||g.lower)return [];
    const log=pair(g.a,g.b,g.league,'all').filter(r=>r.year<y||r.year===y&&r.week<w);
    if(!log.length||log[0].x===log[0].y)return [];
    const lost=log[0].x<log[0].y;
    let run=0;
    while(run<log.length&&(lost?log[run].x<log[run].y:log[run].x>log[run].y))run++;
    return [{g,run,lost,last:log[0]}];
  }).sort((a,b)=>b.run-a.run||Number(b.lost)-Number(a.lost));
  if(rematches.length){
    const {g,run,lost,last}=rematches[0];
    card('Grudge Report',g.league,lost?`${name(g.a)} gets even for the last meeting.`:`${name(g.a)} takes ${run+1} straight against ${name(g.b)}.`,
      `${name(g.a)} ${lost?'lost':'won'} by ${fixed(Math.abs(last.x-last.y))} in ${last.year}, Week ${last.week}${lost&&run>1?`, part of a ${run}-game losing streak in the series`:''}. This time ${name(g.a)} won by ${fixed(g.margin)}.`,
      deskLink(g),'See the history');
  }
  const records=selected.flatMap(s=>{
    const old=snapshots.filter(v=>v.league===s.league&&v.year<y).flatMap(v=>wkGames(v,w));
    if(!old.length)return [];
    const scores=old.flatMap(g=>[g.x,g.y]);
    return rows.filter(g=>g.league===s.league).flatMap(g=>[g.a,g.b].map(id=>{
      const v=id===g.a?g.x:g.y;
      return {g,id,v,n:scores.length,beat:scores.filter(p=>p<v).length};
    }));
  }).sort((a,b)=>b.beat/b.n-a.beat/a.n);
  if(records.length){
    const {g,id,v,n,beat}=records[0];
    card('Stat of the Week',g.league,`${name(id)} clears ${beat} of ${n}.`,
      `The archive has ${n} earlier Week ${w} team scores in ${labels[g.league]}. ${name(id)}’s ${fixed(v)} topped ${beat===n?'every one of them':beat+' of them'}.`,
      wkBox(g,id),'See the starters');
  }
  if(!cards.length)return '';
  return `<section class="ds-stories">${section('The back page',`rewind/${f}/${y}/${w}`,'Playoff rewind')}
    <div>${cards.slice(0,3).join('')}</div>${cards.length>3?`<details><summary>More columns · ${columns.slice(3).join(' / ')}</summary><div>${cards.slice(3).join('')}</div></details>`:''}
    ${losses.length?`<small>Pain gives up to 50 points for the share of opponents beaten, 25 for a margin approaching zero inside ten points and 25 for a single swap that could flip the game. Bench scenarios use current eligibility and may include reserves unavailable at kickoff.</small>`:''}</section>`;
}
function deskPreseason(st){
  if(st.w<14)return '';
  const firstKickoff=new Date(Date.UTC(st.y,8,1));
  firstKickoff.setUTCDate(1+(8-firstKickoff.getUTCDay())%7+3);
  const rows=clubList('preseason').flatMap(p=>{
    const s=st.selected.find(s=>s.league===p?.league&&p.year===s.year);
    if(!s||typeof p.name!=='string'||!p.name.trim()||!Array.isArray(p.field)||new Set(p.field).size!==6||p.field.length!==6||
      !(Date.parse(p.lockedAt)<firstKickoff.getTime()))return [];
    const board=issue(s,14).board;
    if(!p.field.every(id=>board.some(v=>v.id===id)))return [];
    const b=wkPost(s)?.winners||[];
    const official=[...new Set(b.flatMap(g=>[!g.fromA&&g.a,!g.fromB&&g.b]).filter(Boolean))];
    const field=official.length===6?official:deskField(board);
    const missed=p.field.filter(id=>!field.includes(id));
    return [`<p><b>${esc(p.name)} · ${labels[s.league]} · ${6-missed.length}/6</b> preseason playoff picks landed. ${missed.length?'Missed on '+missed.map(name).join(', ')+'.':'A perfect field.'}</p>`];
  });
  return rows.length?`<div class="wk-receipts">${kicker('The Receipts · Preseason')}${rows.join('')}</div>`:'';
}
function deskGameLine(g){
  const star=wkStar(g,g.a);
  const initial=star?`${esc(playerName(star[0]))} led ${name(g.a)} with ${fixed(star[1])}. `:'';
  if(g.x===g.y)return `${initial}The scores finished level at ${fixed(g.x)}.`;
  if(g.side!=='regular')return initial;
  const season=snapshots.find(s=>s.league===g.league&&s.year===g.year);
  const board=issue(season,g.week).board;
  const team=board.find(t=>t.id===g.a),loser=board.find(t=>t.id===g.b);
  const streak=team.run>=3?`${name(g.a)} has won ${team.run} in a row.`:loser.run<=-3?`${name(g.b)} has lost ${-loser.run} straight.`:'';
  const detail=g.margin<5?`${name(g.a)} held off ${name(g.b)} by ${fixed(g.margin)}.`:streak||`${name(g.a)} moves to ${wl(team)} and ${name(g.b)} to ${wl(loser)}.`;
  return initial+detail;
}

function deskFavorite(){
  const id=clubRead('favorite');
  return valid(id)?id:'';
}
function deskHomeGame(s,id){
  const w=wkLast(s),l=s.league,y=s.year,reg=Math.min(w,s.through);
  const game=wkGames(s,w).find(g=>deskIn(g,id));
  const next=w<17&&wkGames(s,w+1,true).find(g=>deskIn(g,id));
  const post=wkPost(s),bracket=post?.winners||[],other=post?.losers||[];
  const bye=(list,week)=>week===15&&list.some(g=>g.round===2&&((!g.fromA&&g.a===id)||(!g.fromB&&g.b===id)));
  const isBye=n=>bye(bracket,n)||bye(other,n);
  const row=s.standings.find(r=>r.id===id);
  const points=game?.a===id?game.x:game?.y;
  const v=game?.a===id?game.y:game?.x;
  const past=games.filter(g=>g.league===l&&g.year<=y&&deskIn(g,id));
  const best=past.reduce((n,g)=>Math.max(n,g.a===id?g.x:g.y),0);
  const win=game?.lower?'Toilet bowl':points===v?'T':points>v?'W':'L';
  let result=isBye(w)?'First-round bye':'No game';
  if(game)result=`<a href="${wkBox(game,id)}">${win} · ${fixed(points)}–${fixed(v)} vs ${name(deskOther(game,id))}</a>`;
  const star=game&&wkStar(game,id);
  const blurb=game&&editions.find(e=>e.year===y&&e.week===w)?.copy?.both?.games?.[l]?.[game.a];
  const story=blurb?esc(blurb):game&&w<=14&&points===best?`Your best archived ${labels[l]} regular-season score.`:
    star?`${esc(playerName(star[0]))} led your starters with ${fixed(star[1])}.`:'';
  let path='';
  if(reg>0){
    const board=issue(s,reg).board,field=deskField(board);
    const title=bracket.some(g=>deskIn(g,id)),lower=other.some(g=>deskIn(g,id));
    if(reg===14&&(title||lower))path=title?'Championship bracket':post.toilet?'Toilet bowl':'Consolation';
    else if(field.includes(id))path=id===field[5]?'Holds the points berth':'Top five by record';
    else path=`${fixed((board.find(r=>r.id===field[5]).pts-board.find(r=>r.id===id).pts)/100)} behind the points berth`;
  }
  const future=next?`<a href="${deskLink(next,id)}">W${w+1} · ${wkKind(next)} vs ${name(deskOther(next,id))}</a>`:
    w===17?`<a href="#wrapped/${l}/${y}/${id}">Your season in review</a>`:
    `<a href="#playoffs/${l}/${y}/${bye(other,w+1)?'consolation':'championship'}">${isBye(w+1)?'First-round bye · See your path':'Check the bracket'}</a>`;
  return `<article>${kicker(`${labels[l]} · W${w} ${game?'final':''}`)}<h3>${result}</h3>
    <p>${story}${story?` <a href="#recaps/${l}/${y}/${w}">Read issue</a>`:''}</p><p><a href="#rewind/${l}/${y}/${w}/${id}">${wl(row)} · ${path}</a></p>
    <b>${future}</b><small>Best regular-season score on file · ${fixed(best)}</small></article>`;
}
function deskHome(f){
  const id=deskFavorite(),st=recapState('both',year);
  const message='<span class="ds-message" id="ds-message" role="status"></span>';
  if(!id)return `<div class="ds-start"><div><b>Your week</b><small>Choose a team to see your scores and next matchup. Saved in this browser.</small></div>
    <select id="ds-team" aria-label="Choose your team"><option value="">Choose your team</option>
    ${ownerChoices().map(([key,label])=>`<option value="${esc(key)}">${esc(label)}</option>`).join('')}</select>${message}</div>`;
  const chooseTeam=`<details id="ds-choose"><summary>Change team</summary>
    <div>${choose('Owner','ds-team',ownerChoices(),id)}
    <button id="ds-save">Save</button><button id="ds-clear">Reset</button>
    <small>Remembered on this browser only.</small></div></details>`;
  const list=st.selected.filter(s=>inFormat(s,f)&&s.standings.some(r=>r.id===id));
  const withTwo=st.w<17&&deskDoubles({...st,w:st.w+1}).some(t=>t.id===id);
  return `<section class="ds-personal box" style="${deskTheme(id)}">
    <div class="ds-band"><svg viewBox="-16 -16 432 352" aria-hidden="true">${museumHelmet(id)}</svg>
    <h2>${name(id)} <span>· My teams</span></h2>${chooseTeam}${message}</div>
    <div class="ds-clubs">${list.length?list.map(s=>deskHomeGame(s,id)).join(''):`<p>${name(id)} has no team in ${labels[f]}. <a href="#home/both">Show both leagues</a></p>`}</div>
    <div class="ds-links"><a href="#cross/both/${year}/${st.w}/${id}">My week</a>
    ${withTwo?`<a href="#double/both/${year}/${st.w+1}/${id}">My doubleheader</a>`:''}
    <a href="#wrapped/both/${year}/${id}">Jet Lag Wrapped</a><a href="#legends/both/lineup/${year}/${id}">All-time lineup</a>
    <a href="#team/${id}/both">Career records</a></div></section>`;
}
function bindDeskHome(f){
  const panel=$('ds-home');
  if(!panel||!$('ds-team'))return;
  const remember=id=>{
    if(id&&!valid(id))return;
    const saved=clubSave('favorite',id);
    panel.innerHTML=deskHome(f);
    bindDeskHome(f);
    $('ds-message').textContent=saved?(id?'Team saved.':'Preference cleared.'):'Browser storage unavailable. Only this tab changed.';
    const focus=$('ds-choose')?.querySelector('summary')||$('ds-team');
    focus.focus({preventScroll:true});
  };
  if($('ds-save'))$('ds-save').onclick=()=>remember($('ds-team').value);
  else $('ds-team').onchange=()=>{if(valid($('ds-team').value))remember($('ds-team').value);};
  if($('ds-clear'))$('ds-clear').onclick=()=>remember('');
}
function deskExplore(f){
  const st=recapState('both',year),next=Math.min(17,st.w+1);
  const features=[
    [`double/both/${year}/${next}`,'Game day','Doubleheader',`Replay Week ${next} in both leagues.`],
    [`charts/${f}/schedule/${year}`,'Charts','Whose schedule?','Swap a season’s worth of opponents.'],
    [`rewind/${f}/${year}/${st.w}`,'Playoffs','The sixth spot','Watch the race change week by week.'],
    [`wrapped/${f}/${year}`,'Year in review','Jet Lag Wrapped','Save your season as a shareable card.'],
    [`offseason/${f==='redraft'?'redraft/board':'dynasty/window'}`,'Offseason','Build a contender','Revisit picks, trades and breakouts.'],
    [`legends/${f}/lineup`,'Record book','All-time lineups','Put your best starts on one roster.']
  ];
  return section('Beyond the scoreboard')+`<div class="ds-explore">${features.map(([link,over,h,p])=>
    `<a href="#${link}">${kicker(over)}<h3>${h}</h3><span>${p}</span></a>`).join('')}</div>`;
}

// Career rates use completed seasons. Lower finishing places are better.
function deskCareer(a,b,f){
  const pool=active.map(({id})=>({id,...stats(entries(id,f))})).filter(t=>t.n);
  const pair=[a,b].map(id=>pool.find(t=>t.id===id));
  if(pair.some(t=>!t))return null;
  const metrics=[
    ['Win %',t=>t.wins,t=>pct(t.wins,1)],
    ['Playoffs',t=>t.playoffs/t.n,t=>pct(t.playoffs,t.n)],
    ['Podiums',t=>t.podium/t.n,t=>pct(t.podium,t.n)],
    ['Titles',t=>t.rings/t.n,t=>pct(t.rings,t.n)],
    ['Finish',t=>-t.avg,t=>fixed(t.avg)],
    ['Reg. rank',t=>-t.regular,t=>fixed(t.regular)]
  ];
  return metrics.map(([short,value,display])=>{
    const field=pool.map(value);
    return {short,scores:pair.map(t=>({fraction:matchPercentile(value(t),field),raw:display(t)}))};
  });
}
function deskYears(a,b,f){
  return snapshots.filter(s=>inFormat(s,f)&&s.through>0&&[a,b].every(id=>s.games.some(g=>g[0]===1&&(g[1]===id||g[2]===id))));
}
function deskTrend(a,b,s){
  const g={a,b,year:s.year,league:s.league,week:s.through+1};
  return matchChart(g,matchSeason(s,g));
}
function deskCompare(a,b,f){
  const list=deskYears(a,b,f),axes=deskCareer(a,b,f);
  if(!list.length&&!axes)return '';
  const themes=[a,b].map((id,i)=>`--match-${i}:${museumPalette(id).field}`).join(';');
  return `<div class="match-page ds-compare" style="${themes}">
    ${list.length?`<div class="ds-top"><h2>Side by side</h2>${choose('Weekly scores','ds-chart-year',list.map((s,i)=>[i,season(s)]),0)}</div>`:''}
    <div class="match-grid">${list.length?`<div id="ds-chart-panel">${deskTrend(a,b,list[0])}</div>`:''}
    ${axes?matchRadar({a,b},{axes,career:true}):''}</div></div>`;
}
function bindDeskCompare(a,b,f){
  const select=$('ds-chart-year');
  if(!select)return;
  const list=deskYears(a,b,f);
  const bind=()=>{
    const s=list[+select.value];
    bindMatchTrend(s,{a,b,year:s.year,league:s.league,week:s.through+1});
  };
  select.onchange=()=>{
    $('ds-chart-panel').innerHTML=deskTrend(a,b,list[+select.value]);
    bind();
  };
  bind();
}
