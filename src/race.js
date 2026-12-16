'use strict';

// All internal scores use integer hundredths. Only the schedule crosses the replay cutoff.
function raceConfig(f,y,w,id){
  const seasons=(typeof snapshots==='undefined'?[]:snapshots||[]).filter(s=>s.games?.length&&s.through>=1);
  const league=formats.includes(f)?f:'dynasty';
  const choices=seasons.filter(s=>s.league===league);
  const s=choices.find(s=>s.year===Number(y))||choices[0];
  if(!s)return null;
  const po=(typeof postseason==='undefined'?[]:postseason?.seasons||[]).find(p=>p.year===s.year&&p.league===league);
  const bracket=(po?.winners||[]).filter(g=>!(g.place>1)).sort((a,b)=>a.match-b.match);
  const last=Math.max(Math.min(s.through,14),...bracket.filter(g=>g.winner).map(g=>g.week));
  const week=Number.isInteger(Number(w))&&Number(w)>=1&&Number(w)<=last?Number(w):last;
  const ids=[...new Set(s.games.filter(g=>g[0]===1).flatMap(g=>g.slice(1,3)))].sort();
  const replacement=week>=14&&bracket.find(g=>g.round===1&&g.originalA);
  const focus=ids.includes(id)?id:ids.includes(replacement?.a)?replacement.a:ids.includes('bennyg')?'bennyg':ids[0];
  const games=[];
  for(let v=1;v<=14;v++){
    const rows=s.games.filter(g=>g[0]===v);
    const slate=rows.length?rows:(s.schedule||[]).filter(g=>g[0]===v);
    const set=new Set(slate.flatMap(g=>g.slice(1,3)));
    if(ids.length!==12||slate.length!==6||!ids.every(k=>set.has(k)))return null;
    for(const [weekNo,a,b] of slate){
      const entry={week:weekNo,a:ids.indexOf(a),b:ids.indexOf(b),key:games.length};
      if(v<=week){
        const row=rows.find(g=>g[1]===a);
        if(!Number.isFinite(row?.[3])||!Number.isFinite(row?.[4]))return null;
        entry.score=[Math.round(row[3]*100),Math.round(row[4]*100)];
      }
      games.push(entry);
    }
  }
  return {s,league,choices,week,last,focus,ids,games,bracket};
}

// Only direct entrants can be read ahead. Later-round participants come from settled feeder games.
function raceBracket(c){
  if(c.week<14||c.bracket.length!==5)return null;
  const matches=[],field=[],byes=[],changes=[];
  for(const g of c.bracket){
    const side=(id,from,before)=>{
      if(from)return matches.find(p=>'W'+p.match===from)?.winner??-1;
      const slot=c.ids.indexOf(id);
      field.push(slot);
      if(g.round===2)byes.push(slot);
      if(before&&before!==id)changes.push([before,id]);
      return slot;
    };
    const a=side(g.a,g.fromA,g.originalA),b=side(g.b,g.fromB,g.originalB);
    const win=g.week<=c.week?c.ids.indexOf(g.winner):-1;
    const winner=a>=0&&b>=0&&(win===a||win===b)?win:-1;
    matches.push({a,b,winner,week:g.week,match:g.match,
      fromA:g.fromA,fromB:g.fromB,score:winner<0?null:[g.x,g.y]});
  }
  if(field.length!==6||field.includes(-1)||new Set(field).size!==6||byes.length!==2)return null;
  return {field,byes,matches,changes};
}
function raceField(order,pf,straight){
  const field=order.slice(0,6);
  if(!straight)for(let i=6;i<order.length;i++)if(pf[order[i]]>pf[field[5]])field[5]=order[i];
  return field;
}

function raceModel(c,edits=new Map(),straight=false,trials=3000){
  const {ids,focus,week}=c, me=ids.indexOf(focus);
  const official=!straight&&!edits.size?raceBracket(c):null;
  const teams=ids.map((id,i)=>({i,id,w:0,l:0,t:0,pf:0,open:[],play:0,bye:0,title:0,points:0,above:0}));
  const pending=[],samples=[];
  for(const g of c.games){
    const score=edits.get(g.key)||g.score;
    const a=teams[g.a],b=teams[g.b];
    if(!score){
      a.open.push(g.b);
      b.open.push(g.a);
      pending.push(g);
      continue;
    }
    const [x,y]=score;
    a.pf+=x;
    b.pf+=y;
    if(x===y){a.t++;b.t++;}
    else if(x>y){a.w++;b.l++;}
    else{a.l++;b.w++;}
    // A future what-if changes the standings, never the training sample.
    if(g.score)samples.push([g.a,x],[g.b,y]);
  }
  const center=sum(samples,r=>r[1])/samples.length;
  const source=teams.map(()=>0);
  for(const [i,x] of samples)source[i]+=x;
  const played=Math.min(week,14);
  const means=source.map(x=>(x+4*center)/(played+4));
  const residual=samples.map(([i,x])=>x-means[i]);
  const record=teams.map(t=>2*t.w+t.t);
  const total=teams.map(t=>t.pf);
  const compare=(a,b)=>record[b]-record[a]||total[b]-total[a]||a-b;
  const order=teams.map(t=>t.i).sort(compare);
  const projected=raceField(order,total,straight);
  const field=official?.field||projected;
  for(const t of teams){
    t.rank=order.indexOf(t.i)+1;
    t.min=record[t.i];
    t.max=t.min+2*t.open.length;
    t.sos=t.open.length?sum(t.open,i=>source[i])/played/t.open.length/100:null;
  }
  for(const t of teams){
    t.best=1+teams.filter(r=>r.min>t.max).length;
    t.worst=1+teams.filter(r=>r.i!==t.i&&r.max>=t.min).length;
  }
  const [one,two,three,four,five,last]=projected;
  const titlePath=official?.matches||(pending.length?null:[
    {match:1,a:four,b:five,week:15,winner:-1},
    {match:2,a:three,b:last,week:15,winner:-1},
    {match:3,a:one,b:-1,fromB:'W1',week:16,winner:-1},
    {match:4,a:two,b:-1,fromB:'W2',week:16,winner:-1},
    {match:6,a:-1,b:-1,fromA:'W3',fromB:'W4',week:17,winner:-1}
  ]);
  const watch=(g)=>({...g,outcomes:[[],[]]});
  const guides=(pending.length?pending:titlePath?.filter(g=>g.winner<0&&g.a>=0&&g.b>=0)||[]).map(watch);
  const flags=new Int8Array(guides.length);
  const settled=!!titlePath&&titlePath.at(-1).winner>=0;
  const draws=settled?1:trials;
  const wins=[],ranks=order.slice(),champions=[],pfRange=[];
  let state=0x7320b4a1 ^ (c.s.year*379) ^ (c.league==='dynasty'?271:1259);
  function draw(i){
    state^=state<<13;
    state^=state>>>17;
    state^=state<<5;
    return Math.round(means[i]+residual[((state>>>0)*residual.length/4294967296)|0]);
  }
  for(let n=0;n<draws;n++){
    for(const t of teams){record[t.i]=t.min;total[t.i]=t.pf;}
    for(let k=0;k<pending.length;k++){
      const {a,b}=pending[k],x=draw(a),y=draw(b);
      total[a]+=x;
      total[b]+=y;
      if(x===y){record[a]++;record[b]++;flags[k]=-1;}
      else{record[x>y?a:b]+=2;flags[k]=x>y?0:1;}
    }
    ranks.sort(compare);
    const six=official?.field||raceField(ranks,total,straight);
    for(const i of six)teams[i].play++;
    const byes=official?.byes||six;
    teams[byes[0]].bye++;teams[byes[1]].bye++;
    for(const t of teams)if(total[t.i]>total[me])t.above++;
    if(!straight){
      for(const i of six)if(ranks.indexOf(i)>=5)teams[i].points++;
    }
    wins.push(record[me]/2);
    pfRange.push(total[me]);
    const faceoff=(a,b)=>{
      const diff=draw(a)-draw(b);
      return diff>0||(!diff&&ranks.indexOf(a)<ranks.indexOf(b))?a:b;
    };
    let champion;
    if(titlePath){
      for(const g of titlePath){
        const a=g.fromA?champions[Number(g.fromA.slice(1))]:g.a;
        const b=g.fromB?champions[Number(g.fromB.slice(1))]:g.b;
        champion=champions[g.match]=g.winner>=0?g.winner:faceoff(a,b);
      }
      for(let k=0;k<guides.length;k++)flags[k]=champions[guides[k].match]===guides[k].a?0:1;
    }else{
      const [one,two,three,four,five,sixth]=six;
      champion=faceoff(faceoff(one,faceoff(four,five)),faceoff(two,faceoff(three,sixth)));
    }
    teams[champion].title++;
    const hit=six.includes(me),bye=byes[0]===me||byes[1]===me,won=champion===me;
    for(let k=0;k<guides.length;k++){
      if(flags[k]<0)continue;
      const group=guides[k].outcomes[flags[k]];
      group[0]=(group[0]||0)+1;
      if(hit)group[1]=(group[1]||0)+1;
      if(bye)group[2]=(group[2]||0)+1;
      if(won)group[3]=(group[3]||0)+1;
    }
  }
  const team=teams[me],open=!!pending.length;
  const goal=open&&team.play<draws?1:open&&team.bye>0&&team.bye<draws?2:3;
  const swings=[];
  for(const g of guides){
    const [u,v]=g.outcomes;
    if(!(u[0]>=50&&v[0]>=50))continue;
    const a=(u[goal]||0)/u[0],b=(v[goal]||0)/v[0];
    swings.push({week:g.week,for:a>=b?g.a:g.b,against:a>=b?g.b:g.a,
      win:Math.max(a,b),loss:Math.min(a,b),swing:Math.abs(a-b)});
  }
  swings.sort((a,b)=>b.swing-a.swing||a.week-b.week);
  const range=list=>{
    list.sort((a,b)=>a-b);
    return [list[Math.floor(draws*.1)],list[Math.floor(draws*.9)]];
  };
  return {teams,team,field,projected,official,straight,open,draws,settled,goal,swings,
    order,titlePath,bounds:range(wins),pfBounds:range(pfRange),scenario:straight||edits.size>0};
}

function raceOdds(count,draws,exact=false){
  if(!exact){
    if(count/draws<.001)return '&lt;0.1%';
    if(count/draws>.999)return '&gt;99.9%';
  }
  return pct(count,draws);
}
function raceDelta(delta){
  const d=Math.round(1000*delta)/10;
  return (d>0?'+':'')+d.toFixed(1)+' pp';
}
function raceTitleKnown(m,t){
  return m.settled||!m.open&&(!t.play||m.titlePath.some(g=>g.winner>=0&&g.winner!==t.i&&[g.a,g.b].includes(t.i)));
}
function raceStatus(m,t){
  if(m.open){
    const top=m.straight?6:5;
    if(t.worst<=2)return 'Bye secured by record';
    if(t.worst<=top)return 'In by record';
    if(t.best>top)return m.straight?'Outside top six by record':'Points route only';
    return 'In the race';
  }
  if(!m.field.includes(t.i))return m.official?'Outside the field':'Outside projected field';
  if(m.settled&&t.title)return 'Champion';
  const exit=m.titlePath.find(g=>g.winner>=0&&g.winner!==t.i&&[g.a,g.b].includes(t.i));
  if(exit)return 'Lost in Week '+exit.week;
  if(t.bye)return 'First-round bye';
  return m.official?'In the field':'Projected berth';
}
function raceSummary(c,m,prior){
  const {team:t,draws,open,official,scenario}=m;
  const versus=scenario?'vs saved replay':prior?'vs Week '+(c.week-1):'first week';
  const card=(label,key,exact)=>{
    const change=prior?raceDelta(t[key]/draws-prior.team[key]/prior.draws)+' '+versus:versus;
    return '<div><small>'+label+'</small><strong>'+raceOdds(t[key],draws,exact)+'</strong><span>'+change+'</span></div>';
  };
  return `<section class="race-summary"><div>${kicker((scenario?'Your scenario':official?'Sleeper field':'Model')+' · Week '+c.week)}
    <h2>${name(t.id)}</h2><p>${raceStatus(m,t)}</p>
    <small>#${t.rank} · ${wl(t)} · ${fixed(t.pf/100)} PF</small></div>
    ${card('Playoffs','play',!open)}${card('First-round bye','bye',!open)}
    ${card(m.settled?'Champion':'Title estimate','title',raceTitleKnown(m,t))}
  </section>`;
}
function raceRoute(c,m){
  const {team:t,teams,order,projected,straight,open,official,draws}=m;
  const who=i=>name(c.ids[i]);
  const threshold=straight?6:5;
  const target=teams[order[threshold-1]];
  const card=(a,b)=>`<p><b>${a}</b> ${b}</p>`;
  let text='';
  if(open){
    const route=straight?'Top six':t.points>t.play-t.points?'Points berth':'Top five';
    const fractions=straight?'':`Top five in ${raceOdds(t.play-t.points,draws)} of runs. Points berth in ${raceOdds(t.points,draws)}.`;
    text+=card(t.play?'Most common route · '+route:'No berth in this sample',fractions);
    const gap=(target.min-t.min)/2;
    text+=card('Record line',`#${threshold} ${who(target.i)} is ${wl(target)}. ${target.i===t.i?'Holding the last record berth.':who(t.i)+' is '+(gap>0?gap+' win'+(gap===1?'':'s')+' back.':gap<0?-gap+' win'+(gap===-1?'':'s')+' ahead.':'level on wins including half credit for ties.')}`);
    text+=card('Record bounds',`${t.min/2}–${t.max/2} wins. Rank range before schedule constraints · #${t.best}–#${t.worst}.`);
    text+=card('Middle 80% of runs',`${m.bounds.join('–')} wins · ${m.pfBounds.map(x=>fixed(x/100)).join('–')} PF.`);
  }else{
    const byes=official?.byes||projected.slice(0,2);
    text+=card('First-round byes',byes.map(who).join(' and ')+'.');
    if(official){
      for(const [before,after] of official.changes)text+=card('Sleeper change',name(after)+' takes the place of '+name(before)+'.');
      if(official.field.some(i=>!projected.includes(i)))text+=card('Field override','The published bracket supersedes the modeled six.');
    }else text+=card('Hypothetical bracket','The simulator replays all three rounds from these standings.');
    const next=m.titlePath.find(g=>g.winner<0&&[g.a,g.b].includes(t.i));
    if(next){
      const opp=next.a===t.i?next.b:next.a;
      const feeder=next.a===t.i?next.fromB:next.fromA;
      const from=m.titlePath.find(g=>'W'+g.match===feeder);
      const versus=opp>=0?who(opp):from&&from.a>=0&&from.b>=0?'the winner of '+who(from.a)+' vs '+who(from.b):'a pending opponent';
      text+=card('Next game',`Week ${next.week} against ${versus}.`);
    }
    if(!t.play)text+=card('Replay the bubble',`<a href="#race/${c.league}/${c.s.year}/13/${t.id}">Go back to Week 13</a> to try another finish.`);
  }
  if(!straight){
    const bubble=order.slice(5).filter(i=>i!==t.i).sort((a,b)=>teams[b].pf-teams[a].pf)[0];
    const delta=(t.pf-teams[bubble].pf)/100;
    text+=card(open?'Points race':'Points comparison',
      `${who(t.i)} ${delta===0?'is tied with':delta>0?'leads':'trails'} ${who(bubble)}${delta?' by '+fixed(Math.abs(delta))+' PF':''}. ${who(bubble)} has the most points among the other teams outside the top five.`);
  }
  if(open){
    const chaser=teams.filter(r=>r.pf<t.pf&&r.above).sort((a,b)=>b.above-a.above||b.pf-a.pf)[0];
    if(chaser)text+=card('Watch '+who(chaser.i),`${fixed((t.pf-chaser.pf)/100)} points behind now. Finishes ahead of ${who(t.i)} on points in ${raceOdds(chaser.above,draws)} of runs.`);
  }
  return `<section class="box race-route"><h3>${open?'Paths to the playoffs':official?'Official field':'Scenario field'}</h3>${text}</section>`;
}
function raceGuide(c,m){
  const who=i=>name(c.ids[i]);
  const goal=['','playoff','bye','title'][m.goal];
  const rows=m.swings.filter(g=>g.swing>=.01);
  // Keep the most important game overall and then show useful help from other owners.
  const shortlist=rows.filter((g,i)=>!i||![g.for,g.against].includes(m.team.i)).slice(0,4);
  const swing=g=>`<li><div><b>W${g.week} · ${who(g.for)}</b> over ${who(g.against)}
    <small>${pct(g.win,1)} with a win · ${pct(g.loss,1)} with a loss</small></div><strong>${raceDelta(g.swing)}</strong></li>`;
  const status=m.settled?'The title game is final.':!m.open&&!m.team.play?'This owner is outside the title bracket.':!m.open&&m.titlePath.some(g=>g.winner>=0&&g.winner!==m.team.i&&[g.a,g.b].includes(m.team.i))?'This owner’s title run has ended.':'No matchup moved these odds by a full percentage point in the sample.';
  return `<section class="box race-guide"><h3>Who to root for</h3>
    ${shortlist.length?`<p class="fine">Largest swing in ${who(m.team.i)}’s ${goal} odds${shortlist.length>1?', then help from other teams':''}.</p>
      <ol>${shortlist.map(swing).join('')}</ol>
      <small>Only swings of at least one point are shown. Each row compares runs where the named team won or lost. Differences under a few percentage points can be sampling noise.</small>`:
    `<p>${status}</p>${m.open?'':`<a href="#playoffs/${c.league}/${c.s.year}/${m.team.play?'championship':'consolation'}">View full bracket and picks →</a>`}`}
    ${m.official?m.official.matches.filter(g=>g.winner>=0).map(g=>`<p class="race-result">W${g.week} · ${who(g.a)} ${fixed(g.score[0])}–${fixed(g.score[1])} ${who(g.b)}<small>${who(g.winner)} ${g.week===17?'wins the title':'advances'}</small></p>`).join(''):''}
    </section>`;
}
function raceBoard(c,m,prior){
  const {draws,open,team:t}=m;
  const rows=m.order.map(i=>{
    const row=m.teams[i];
    const change=prior?raceDelta(row.play/draws-prior.teams[i].play/prior.draws):'—';
    const tag=!open?(row.bye?'Bye':row.play?'In':'Out'):m.field.includes(i)?(i===m.projected[5]&&!m.straight?'PF':'In'):'—';
    const ownerLink=`<a class="owner" href="#race/${c.league}/${c.s.year}/${c.week}/${row.id}" data-race-owner="${row.id}">${name(row.id)}</a>`;
    const odds=raceOdds(row.play,draws,!open);
    return `<tr${i===t.i?' class="race-current"':''}><td>${row.rank} · ${ownerLink}<small>${wl(row)} · ${fixed(row.pf/100)} PF</small></td><td>${tag}</td>
      <td><b>${odds}</b><i class="race-bar" style="--r:${row.play/draws*100}%"></i></td><td>${change}</td>
      <td>${raceOdds(row.bye,draws,!open)}</td><td>${raceOdds(row.title,draws,raceTitleKnown(m,row))}</td>
      <td>${row.sos===null?'—':fixed(row.sos)}</td><td>${i===t.i?'—':signed((row.pf-t.pf)/100)}</td>
      ${open?'<td>'+(i===t.i?'—':raceOdds(row.above,draws))+'</td>':''}</tr>`;
  });
  return section('League odds','playoffs/'+c.league+'/'+c.s.year,'Full bracket')+
    `<p class="fine">Select an owner to explore their path. Field shows ${open?'who would qualify today':m.official?'the official entrants':'the modeled six'}. Playoff change ${m.scenario?'compares your scenario with the saved replay':prior?'is measured from Week '+(c.week-1):'starts in Week 2'}.</p>
    <div class="box race-board">${table(['Owner','Field','Playoffs','Change','Bye','Title','SOS','PF gap',...(open?['Finish ahead on PF']:[])],rows)}</div>
    <p class="fine race-note">SOS is the average weekly score of remaining opponents. PF is points for. Gaps ${open?'and chances to finish ahead on points are':'are'} relative to ${name(t.id)}. A tie counts as half a win. Changes use percentage points (pp).</p>`;
}

function raceInputs(c,w,edits){
  return c.games.filter(g=>g.week===w).map(g=>{
    const entry=edits.get(g.key)||g.score;
    const side=(i,j)=>`<label>${name(c.ids[i])}<input type="number" inputmode="decimal" step="0.01" min="-999.99" max="999.99"
       id="race-score-${g.key}-${j}" placeholder="Sim" value="${entry?fixed(entry[j]/100):''}"${g.score?' required':''}></label>`;
    return `<div class="${edits.has(g.key)?'race-edited':''}">${side(g.a,0)}${side(g.b,1)}</div>`;
  }).join('');
}
function raceResults(c,edits,straight){
  const m=raceModel(c,edits,straight);
  const prior=m.scenario?raceModel(c):c.week>1?raceModel(raceConfig(c.league,c.s.year,c.week-1,c.focus)):null;
  const status=m.scenario?`<p class="notice">Scenario · ${edits.size} game${edits.size===1?'':'s'} changed · ${straight?'Straight top six':'Top five + points'}. Playoff results are simulated from the first round. Saved scores are untouched.</p>`:'';
  return status+raceSummary(c,m,prior)+
    `<div class="split race-stories">${raceRoute(c,m)}${raceGuide(c,m)}</div>`+raceBoard(c,m,prior);
}
function raceView(f,y,w,id){
  const c=raceConfig(f,y,w,id);
  const head=title('Postseason','Playoff Machine','Rewind to any saved week, change a score and see who gets in.');
  if(!c)return head+empty('A complete 14-week schedule and at least one week of scores are needed for this replay.');
  const {s,league,week,ids,focus}=c;
  const pane=Math.min(week+1,14);
  const weeks=Array.from({length:c.last},(_,k)=>[c.last-k,'Week '+(c.last-k)]);
  const picks=ids.map(k=>[k,owners[k]?.owner||k]);
  return `<div class="race">${head}
    <div class="race-controls">${tabs(league,formats,v=>'race/'+v+'/'+s.year+'/'+week+'/'+focus)}
      ${choose('Season','race-year',c.choices.map(v=>[v.year,v.year]),s.year)}
      ${choose('Through','race-week',weeks,week)}
      ${choose('Owner','race-owner',picks,focus)}
      <a href="#rewind/${league}/${s.year}/${week}/${focus}">Playoff rewind</a><button type="button" id="race-jump">Edit scores ↓</button>
    </div>
    <p class="fine race-note">${season(s)} · Through Week ${week} · Both leagues take the top five by record plus the highest remaining points total. Sleeper’s published bracket takes priority.</p>
    <div id="race-output" tabindex="-1">${raceResults(c,new Map(),false)}</div>
    <details class="box race-info"><summary>How the estimates work</summary>
      <p>Each replay uses the saved schedule and 3,000 repeatable simulations. Only regular-season scores through the selected week inform team strength. Four games at the league mean pull each team average toward the pack. A simulated score adds a randomly drawn difference between an observed score and its team’s adjusted average.</p>
      <p>Both leagues award the sixth berth to the highest points total outside the top five. The model assumes half credit for ties, then points for and finally owner key to break record ties. Standing breaks a tie for the points berth. The top two get byes. No. 1 plays the 4–5 winner and No. 2 plays the 3–6 winner. Higher regular-season rank wins a simulated playoff tie. Tiebreaks, byes and matchups are modeling assumptions. Official results and byes take precedence in an unedited replay.</p>
      <p>Scores are drawn independently. Injuries, roster moves and lineup changes are outside this model. Estimates below 0.1% or above 99.9% do not establish elimination or a clinch. Record bounds allow every open game to go either way and can be wider than the actual possibilities. The guide skips ties and games with fewer than 50 wins on either side.</p>
      <p>Use the editor to change recorded scores or fill in future games. Future entries count toward standings only. An edited regular season starts a fresh projected playoff bracket. Switching season, league or cutoff clears the scenario.</p>
    </details>
    ${section('Score replay','recaps/'+league+'/'+s.year+'/'+week,'Week '+week+' recap')}
    <form class="box race-edit" id="race-edit">
      <div class="race-options">${choose('Edit week','race-edit-week',Array.from({length:14},(_,i)=>[i+1,'Week '+(i+1)+(i+1>week?' · Open':' · Saved')]),pane)}
        ${choose('Qualifying rule','race-rule',[['pf','Top five + points'],['six','Straight top six']],'pf')}
      </div>
      <p class="fine">Enter both scores or leave an open game blank to simulate it. Applying changes keeps your other edited weeks. All edits stay on this page.</p>
      <div class="race-grid" id="race-grid">${raceInputs(c,pane,new Map())}</div>
      <div class="race-actions"><button type="submit">Apply scores</button><button type="button" id="race-reset">Reset all</button>
        <span id="race-feedback" role="status"></span></div>
    </form>
  </div>`;
}
function bindRace(f,y,w,id){
  const form=$('race-edit');
  if(!form||!$('race-output')||!$('race-edit-week'))return;
  const c=raceConfig(f,y,w,id);
  if(!c)return;
  let pane=Math.min(c.week+1,14),edits=new Map(),straight=false;
  const scores=$('race-grid'),output=$('race-output'),selection=$('race-edit-week'),feedback=$('race-feedback');
  const route=(year,week)=>'race/'+c.league+'/'+year+'/'+week+'/'+c.focus;
  const showScores=()=>{scores.innerHTML=raceInputs(c,pane,edits);};
  const update=()=>{
    output.innerHTML=raceResults(c,edits,straight);
    const edited=[...new Set([...edits.keys()].map(k=>c.games[k].week))].sort((a,b)=>a-b);
    feedback.textContent=edited.length?'Edited weeks · '+edited.join(', '):straight?'Straight top six applied.':'Saved scores restored.';
    output.focus?.({preventScroll:true});
    output.scrollIntoView?.({block:'start'});
  };
  const focusOn=key=>{
    if(!c.ids.includes(key))return;
    c.focus=key;
    $('race-owner').value=key;
    if(typeof document.querySelectorAll==='function'){
      document.querySelectorAll('.race-controls .tabs a').forEach(a=>{a.hash=a.hash.split('/').slice(0,4).join('/')+'/'+key;});
    }
    if(typeof window!=='undefined')window.history?.replaceState?.(null,'','#'+route(c.s.year,c.week));
    update();
  };
  $('race-year').onchange=()=>{location.hash=route(Number($('race-year').value),c.week);};
  $('race-week').onchange=()=>{location.hash=route(c.s.year,Number($('race-week').value));};
  $('race-owner').onchange=()=>focusOn($('race-owner').value);
  output.onclick=e=>{
    const link=e.target.closest('[data-race-owner]');
    if(!link||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();focusOn(link.dataset.raceOwner);
  };
  $('race-jump').onclick=()=>{form.scrollIntoView?.({block:'center'});selection.focus?.({preventScroll:true});};
  const capture=()=>{
    if(form.reportValidity&&!form.reportValidity())return false;
    const copy=new Map(edits);
    for(const g of c.games.filter(g=>g.week===pane)){
      const fields=[0,1].map(i=>$('race-score-'+g.key+'-'+i));
      if(!fields.every(Boolean))return false;
      const filled=fields.filter(e=>e.value!=='').length;
      if(filled===1||!filled&&g.score){
        feedback.textContent='Enter both scores for '+(owners[c.ids[g.a]]?.owner||c.ids[g.a])+' vs '+(owners[c.ids[g.b]]?.owner||c.ids[g.b])+'.';
        fields.find(e=>e.value==='').focus?.();
        return false;
      }
      const pair=fields.map(e=>Math.round(Number(e.value)*100));
      if(!pair.every(n=>Number.isFinite(n)&&Math.abs(n)<=99999))return false;
      if(!filled||pair.every((n,i)=>g.score?.[i]===n))copy.delete(g.key);
      else copy.set(g.key,pair);
    }
    edits=copy;
    return true;
  };
  selection.onchange=()=>{
    if(!capture()){selection.value=String(pane);return;}
    pane=Number(selection.value);
    showScores();
    feedback.textContent='Apply scores to update the replay.';
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(!capture())return;
    straight=$('race-rule').value==='six';
    showScores();
    update();
  };
  $('race-reset').onclick=()=>{
    edits.clear();straight=false;
    $('race-rule').value='pf';
    showScores();
    update();
  };
}
