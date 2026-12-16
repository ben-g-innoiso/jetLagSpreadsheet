'use strict';

// The pick is always the higher score, even on the losing side of a toilet bowl.
function clubFixtures(s,bracket){
  const rows=[];
  function add(week,a,b,x,y,side,final){
    if(!week||!a||!b||a===b)return;
    const key=[s.league,s.year,week,...[a,b].sort()].join('-');
    if(rows.some(r=>r.key===key))return;
    final=!!final&&Number.isFinite(x)&&Number.isFinite(y);
    const winner=final&&x!==y?(x>y?a:b):null;
    rows.push({league:s.league,year:s.year,week,a,b,x:final?x:null,y:final?y:null,side,final,winner,key});
  }
  for(const [w,a,b,x,y] of s.games||[])if(w<=s.through)add(w,a,b,x,y,'regular',true);
  for(const [w,a,b] of s.schedule||[]){
    if(w>s.through&&w<(bracket?.firstWeek||15))add(w,a,b,null,null,'regular',false);
  }
  for(const [list,side] of [['winners','championship'],['losers','consolation']]){
    for(const g of bracket?.[list]||[])add(g.week,g.a,g.b,g.x,g.y,side,[g.a,g.b].includes(g.winner));
  }
  return rows.sort((a,b)=>a.week-b.week);
}
function clubSame(p,g){
  return p?.league===g.league&&p.year===g.year&&p.week===g.week;
}
function clubPair(g,a,b){
  return (g.a===a&&g.b===b)||(g.a===b&&g.b===a);
}
// Called at snapshot publication. Never reconstruct picks from a completed week.
function clubFreeze(s,bracket,lockedAt,existing=[]){
  if(!s?.through||!Number.isFinite(Date.parse(lockedAt))||typeof analyticsModel!=='function')return [];
  const rows=clubFixtures(s,bracket);
  const next=rows.find(g=>!g.final&&g.week>s.through);
  if(!next||rows.some(g=>g.final&&g.week>=next.week))return [];
  const eligible=rows.filter(g=>g.week===next.week&&!existing.some(p=>clubSame(p,g)&&clubPair(g,p.a,p.b)));
  if(!eligible.length)return [];
  const model=analyticsModel({...s,games:s.games.filter(([w])=>w<=s.through)});
  const power=id=>model.rows.find(r=>r.id===id)?.power;
  return eligible.flatMap(({league,year,week,a,b})=>{
    const x=power(a),y=power(b);
    if(!Number.isFinite(x)||!Number.isFinite(y)||x===y)return [];
    return [{league,year,week,a,b,through:s.through,lockedAt,model:x>y?a:b,powerA:x,powerB:y}];
  });
}
function clubList(key){
  return typeof community!=='undefined'&&Array.isArray(community?.[key])?community[key]:[];
}
function clubGames(f,y,w){
  const posts=typeof postseason==='undefined'?[]:postseason?.seasons||[];
  return (snapshots||[]).filter(s=>s.year===+y&&inFormat(s,f)).flatMap(s=>{
    const post=posts.find(p=>p.year===s.year&&p.league===s.league);
    return clubFixtures(s,post).filter(g=>!w||g.week===+w).map(g=>{
      const validPick=id=>id===g.a||id===g.b;
      const model=clubList('picks').find(p=>clubSame(p,g)&&clubPair(g,p.a,p.b)&&validPick(p.model)
        &&Number.isInteger(p.through)&&p.through>0&&p.through<g.week&&Number.isFinite(Date.parse(p.lockedAt)));
      const card=clubList('guests').find(p=>clubSame(p,g)&&typeof p.name==='string'&&p.name.trim()
        &&Array.isArray(p.picks)&&Number.isFinite(Date.parse(p.lockedAt)));
      const guest=card?.picks.find(r=>Array.isArray(r)&&clubPair(g,r[0],r[1])&&validPick(r[2]));
      const rating=id=>model?.a===id?model.powerA:model?.powerB;
      return {...g,model:model?.model||null,through:model?.through||null,lockedAt:model?.lockedAt||null,
        powerA:rating(g.a)??null,powerB:rating(g.b)??null,
        guest:guest?.[2]||null,guestName:guest?card.name:null,guestAt:guest?card.lockedAt:null};
    });
  });
}
function clubBelt(l,y){
  const s=snapshots.find(s=>s.year===+y&&s.league===l);
  let holder=completed.find(c=>c.year===+y-1&&c.league===l)?.results.find(r=>r.place===1)?.teamId;
  const rows=[];
  for(let week=1;holder&&week<=s?.through;week++){
    const game=s.games.find(([w,a,b])=>w===week&&(holder===a||holder===b));
    if(!game)break;
    const [,a,b,u,v]=game;
    const [challenger,x,y]=holder===a?[b,u,v]:[a,v,u];
    const winner=x>=y?holder:challenger;
    rows.push({week,holder,challenger,x,y,winner});
    holder=winner;
  }
  return rows;
}
// Drop the lowest scorer still in the contest. A tie carries over to next week.
function clubSurvival(s){
  let alive=[];
  const rounds=[];
  for(let week=1;week<=s.through;week++){
    const scores=new Map(s.games.filter(g=>g[0]===week).flatMap(([,a,b,x,y])=>[[a,x],[b,y]]));
    if(week===1)alive=[...scores.keys()];
    if(alive.length<=1||alive.some(id=>!Number.isFinite(scores.get(id))))break;
    const floor=Math.min(...alive.map(id=>scores.get(id)));
    const low=alive.filter(id=>scores.get(id)===floor);
    if(low.length===1)alive=alive.filter(id=>id!==low[0]);
    rounds.push({week,floor,low,left:alive.length});
  }
  return {alive,rounds};
}

const clubModes=[['picks','Pick’em'],['belt','Traveling belt'],['survival','Survival'],['awards','Awards']];
const clubAwards=[['mvp','Manager of the year'],['rival','Toughest opponent'],['gm','Best dealmaker']];
const clubMemory=new Map();
function clubRead(key){
  if(clubMemory.has(key))return clubMemory.get(key);
  try{return localStorage.getItem('jetlag.club.'+key)||'';}catch{return '';}
}
function clubSave(key,value){
  clubMemory.set(key,value);
  try{
    if(value)localStorage.setItem('jetlag.club.'+key,value);
    else localStorage.removeItem('jetlag.club.'+key);
    return true;
  }catch{return false;}
}
function clubMine(g){
  const id=clubRead(g.key);
  return id===g.a||id===g.b?id:null;
}
function clubRoster(s){
  const ids=new Set([...(s.standings||[]).map(r=>r.id),...s.games.flatMap(([,a,b])=>[a,b])]);
  return teams.filter(t=>ids.has(t.id)).map(t=>[t.id,t.owner]).sort((a,b)=>a[1].localeCompare(b[1]));
}
function clubState(f,mode,y,w){
  f=formats.includes(f)?f:'both';
  mode=clubModes.some(([k])=>k===mode)?mode:'picks';
  const years=yearOptions(f);
  y=years.some(([k])=>k===+y)?+y:years[0]?.[0]||year;
  const seasons=snapshots.filter(s=>inFormat(s,f)&&s.year===y);
  const rows=mode==='picks'?clubGames(f,y):[];
  const weeks=[...new Set(rows.map(g=>g.week))].sort((a,b)=>a-b);
  w=weeks.includes(+w)?+w:weeks.find(v=>rows.some(g=>g.week===v&&!g.final))||weeks.at(-1);
  return {f,mode,y,w,years,seasons,rows,weeks,slate:rows.filter(g=>g.week===w)};
}
function clubHeader({league,year},links=''){
  return `<div class="club-head"><div>${badge(league)}<h3>${esc(leagueNames[league])}</h3></div>${links}</div>`;
}
function clubScore(rows,getPick){
  const result={right:0,total:0,pending:0,ties:0};
  for(const g of rows){
    const id=getPick(g);
    if(!id)continue;
    if(!g.final)result.pending++;
    else if(!g.winner)result.ties++;
    else{
      result.total++;
      if(id===g.winner)result.right++;
    }
  }
  return result;
}
function clubStandings(rows){
  const guests=[...new Set(rows.map(g=>g.guestName).filter(Boolean))];
  const line=(who,get)=>{
    const r=clubScore(rows,get);
    return tr(who,r.right+' / '+r.total,pct(r.right,r.total),r.pending,r.ties);
  };
  const scoreboard=table(['Picker','Correct','Hit rate','Open','Ties'],[
    line('Power model',g=>g.model),
    ...guests.map(label=>line(esc(label)+' · Guest',g=>g.guestName===label?g.guest:null)),
    line('You · local',clubMine)
  ]);
  const duels=guests.map(label=>{
    const common=rows.filter(g=>g.guestName===label&&g.model&&g.winner);
    if(!common.length)return '';
    return `<small>${esc(label)} <b>${clubScore(common,g=>g.guest).right}</b> · Model <b>${clubScore(common,g=>g.model).right}</b> · ${common.length} shared ${common.length===1?'game':'games'}</small>`;
  }).join('');
  return scoreboard+(duels?`<div class="club-foot">${duels}</div>`:'');
}
function clubStamp(v){
  const t=new Date(v).toISOString();
  return day(t.slice(0,10))+' · '+t.slice(11,16)+' UTC';
}
function clubPickCard(s,{slate,w}){
  const l=s.league;
  const games=slate.filter(g=>g.league===l);
  const model=games.find(g=>g.model),guest=games.find(g=>g.guest);
  const links=`<a href="#playoffs/${l}/${s.year}/championship">Bracket ↗</a>`;
  function card(g){
    const pick=clubMine(g);
    const side=(id,points)=>{
      const choice=`<b>${name(id)}</b>`;
      if(g.final)return `<div class="club-team ${g.winner===id?'club-win':''}">${choice} ${fixed(points)}</div>`;
      return `<button type="button" class="club-team" data-club-key="${g.key}" data-club-id="${id}" aria-pressed="${pick===id}">${choice}</button>`;
    };
    const label=g.side==='championship'?'Championship':g.side==='consolation'?'Consolation':'Regular season';
    const result=g.final&&!g.winner?'Tie':g.final?'Final':'Pick one';
    const ratings=[g.powerA,g.powerB].every(Number.isFinite)?` · Power ${g.powerA.toFixed(1)} vs ${g.powerB.toFixed(1)}`:'';
    const mine=g.final&&pick?` · You picked ${name(pick)}${g.winner?(g.winner===pick?' ✓':' ✕'):''}`:'';
    return `<div class="club-duel" role="group" aria-label="${labels[l]} · ${label} · ${name(g.a)} vs ${name(g.b)}">
      <small><a href="#compare/${g.a}/${g.b}/${l}">${label} · H2H</a> · ${result}${mine}</small>
      <div class="club-sides">${side(g.a,g.x)}<span>vs</span>${side(g.b,g.y)}</div>
      <small>Model <b>${g.model?name(g.model):'—'}</b>${ratings}${g.guest?` · ${esc(g.guestName)} picked <b>${name(g.guest)}</b>`:''}</small>
    </div>`;
  }
  return `<article class="box">${clubHeader(s,links)}
    ${games.map(card).join('')||empty('No confirmed matchups for Week '+w+'.')}
    <div class="club-foot">
      ${model?`<small><a href="#analytics/${l}/power/${s.year}">Power</a> through Week ${model.through} · Locked ${clubStamp(model.lockedAt)}</small>`:'<small>No model picks recorded for this week.</small>'}
      <small>${guest?`Guest · ${esc(guest.guestName)} · Locked ${clubStamp(guest.guestAt)}`:'No reviewed guest picks for this week.'}</small>
    </div></article>`;
}
function clubProgress(state){
  if(state.mode==='awards'){
    const total=state.seasons.length*clubAwards.length;
    const voted=clubEntries(state,'').reduce((n,e)=>n+Object.keys(e.votes).length,0);
    return voted+' of '+total+' votes';
  }
  const list=state.slate.filter(g=>!g.final);
  return list.filter(clubMine).length+' of '+list.length+' picks';
}
function clubShare(state){
  const vote=state.mode==='awards';
  return `<div class="box club-share" id="club-share">
    <div><b id="club-progress">${clubProgress(state)}</b>
      <small id="club-status" role="status">Saved in this browser when storage is available. Nothing is sent automatically.</small></div>
    <div class="club-actions">
      <button type="button" data-club-copy="text">Copy ${vote?'ballot':'picks'}</button>
      <button type="button" data-club-copy="share" hidden>Share</button>
      <button type="button" data-club-copy="reset">Clear</button>
    </div>
    <details><summary>Send a card for review</summary>
      <p class="fine">Use a public nickname. Send the copied entry to the commissioner${vote?'':' before the first kickoff'}. Only approved entries appear on the shared board. All published entries are public.</p>
      <label>Nickname<input type="text" id="club-nickname" maxlength="32" autocomplete="off"></label>
      <button type="button" data-club-copy="json">Copy entry JSON</button>
    </details>
    <textarea id="club-fallback" hidden readonly rows="5" aria-label="Select and copy your card"></textarea>
  </div>`;
}
function clubPicks(state){
  const {f,y,w,slate,seasons,rows}=state;
  if(!slate.length)return empty('Matchups will appear once the schedule is available.');
  const canPick=slate.some(g=>!g.final);
  return section('Week '+w+' · Pick’em','playoffs/'+f+'/'+y+'/consolation','Consolation bracket ↗')+
    `<p class="fine">${canPick?'Pick the higher scorer.':'The higher score wins.'} In the toilet bowl, that’s the team that avoids advancing. Ties are void.</p>
    ${canPick?clubShare(state):''}
    <div class="club-grid">${seasons.map(s=>clubPickCard(s,state)).join('')}</div>
    ${section(y+' · Season accuracy','recaps/'+f+'/'+y,'Weekly reports')}
    <p class="fine">The model picks the higher power rating from completed regular-season weeks. Equal ratings get no pick. Only recorded picks count. Local picks use the honor system.</p>
    <div class="club-grid">${seasons.map(s=>`<article class="box">${clubHeader(s)}
      <div id="club-board-${s.league}">${clubStandings(rows.filter(g=>g.league===s.league))}</div></article>`).join('')}</div>`;
}
function clubBeltView(s){
  const rows=clubBelt(s.league,s.year);
  if(!rows.length)return `<article class="box">${clubHeader(s)}${empty('A returning champion and a Week 1 result are needed.')}</article>`;
  const moves=rows.filter(r=>r.holder!==r.winner);
  const last=rows.at(-1);
  const belt=`<svg viewBox="0 0 164 88" class="club-belt" aria-hidden="true">
    <path fill="#90411f" stroke="#ffd981" stroke-width="2" d="M3 24h158v40H3z"/>
    <path fill="#f69444" d="M8 29h148v30H8z"/>
    <path fill="#233c56" d="M13 33h138v22H13z"/>
    <g fill="#ffd25a"><circle cx="27" cy="44" r="5"/><circle cx="137" cy="44" r="5"/>
      <path stroke="#a96420" stroke-width="4" d="M82 5 120 21v46L82 83 44 67V21Z"/></g>
    <circle cx="82" cy="44" r="29" fill="#123350" stroke="#fff2c0" stroke-width="3"/>
    <path fill="#ffdb6d" d="m82 20 7 16 17 2-13 12 4 16-15-9-15 9 4-16-13-12 17-2Z"/>
  </svg>`;
  return `<article class="box">${clubHeader(s)}
    <div class="club-result">${belt}${kicker('Week '+last.week+' · Belt holder')}<h3>${owner(last.winner,s.league)}</h3>
      <p>Started with ${name(rows[0].holder)} · ${moves.length} transfers</p></div>
    <ol class="club-chain"><li><small>Start</small>${name(rows[0].holder)}</li>
      ${moves.map(r=>`<li><small>W${r.week}</small>${name(r.winner)}</li>`).join('')}</ol>
    <details class="club-foot"><summary>Every defense</summary>
      ${table(['Week','Holder','Score','Challenger'],rows.map(r=>tr(
        `<a href="#recaps/${s.league}/${s.year}/${r.week}">W${r.week}</a>`,
        r.holder===r.winner?`<b>${name(r.holder)}</b>`:name(r.holder),fixed(r.x)+' – '+fixed(r.y),
        r.challenger===r.winner?`<b>${name(r.challenger)}</b>`:name(r.challenger))))}
    </details></article>`;
}
function clubSurvivalView(s){
  const {alive,rounds}=clubSurvival(s);
  return `<article class="box">${clubHeader(s)}
    ${rounds.length?`<div class="club-result">${alive.length===1?icon('trophy'):''}${kicker(alive.length===1?'Last standing':'Still in')}
      <h3>${alive.map(id=>owner(id,s.league)).join(' · ')}</h3><p>After Week ${rounds.at(-1).week}</p></div>
      ${table(['Week','Eliminated','Low','Left'],rounds.map(r=>tr(
        `<a href="#recaps/${s.league}/${s.year}/${r.week}">W${r.week}</a>`,
        r.low.length===1?owner(r.low[0],s.league):'Tie · '+r.low.map(name).join(' / '),fixed(r.floor),r.left)))}`:
        empty('Survival starts after the first weekly results.')}</article>`;
}

function clubVoteKey(s,k){
  return 'vote-'+s.league+'-'+s.year+'-'+k;
}
function clubBallots(s,roster){
  const seen=new Set();
  return clubList('ballots').filter(b=>{
    if(b?.league!==s.league||b.year!==s.year||typeof b.name!=='string'||!b.name.trim())return false;
    const who=b.name.trim().toLowerCase();
    if(seen.has(who)||!clubAwards.some(([k])=>roster.some(([id])=>id===b.votes?.[k])))return false;
    seen.add(who);
    return true;
  });
}
function clubAwardsView(s){
  const roster=clubRoster(s);
  const ballots=clubBallots(s,roster);
  const panel=clubAwards.map(([k,title])=>{
    const key=clubVoteKey(s,k);
    const totals=roster.map(([id])=>[id,ballots.filter(b=>b.votes[k]===id).length]).filter(r=>r[1]).sort((a,b)=>b[1]-a[1]);
    return `<div class="club-vote">${choose(title,key,[['','Choose an owner'],...roster],clubRead(key))}
      <small>${totals.length?totals.map(([id,n])=>name(id)+' '+n).join(' · '):'No reviewed votes yet'}</small></div>`;
  });
  return `<article class="box">${clubHeader(s)}${panel.join('')}
    <div class="club-foot"><small>Reviewed ballots · ${ballots.length}</small></div></article>`;
}
function clubEntries({mode,seasons,y,w,slate},nickname){
  const lockedAt=new Date().toISOString();
  return seasons.flatMap(s=>{
    const base={league:s.league,year:y,name:nickname};
    if(mode==='awards'){
      const roster=clubRoster(s),votes={};
      for(const [k] of clubAwards){
        const v=clubRead(clubVoteKey(s,k));
        if(roster.some(([id])=>id===v))votes[k]=v;
      }
      return Object.keys(votes).length?[{...base,votes}]:[];
    }
    const picks=slate.filter(g=>g.league===s.league&&!g.final&&clubMine(g)).map(g=>[g.a,g.b,clubMine(g)]);
    return picks.length?[{...base,week:w,lockedAt,picks}]:[];
  });
}
function clubText(entries){
  const display=id=>owners[id].owner;
  return entries.map(e=>{
    const caption=e.picks?'Week '+e.week+' picks':'Awards';
    const header=[e.year+' '+labels[e.league],caption,e.name].filter(Boolean).join(' · ');
    const lines=e.picks?e.picks.map(([a,b,p])=>display(p)+' over '+display(p===a?b:a)):
      clubAwards.filter(([k])=>e.votes[k]).map(([k,t])=>t+' — '+display(e.votes[k]));
    return [header,...lines].join('\n');
  }).join('\n\n');
}
function clubView(f,mode,y,w){
  const state=clubState(f,mode,y,w);
  ({f,mode,y,w}=state);
  const {years,seasons,weeks}=state;
  const tabs=clubModes.map(([k,t])=>`<a href="#club/${f}/${k}/${y}"${k===mode?' aria-current="true"':''}>${t}</a>`).join('');
  const content=()=>{
    if(mode==='picks')return clubPicks(state);
    if(mode==='awards')return section(y+' · League awards')+
      '<p class="fine">Choose one owner per award. Copy your ballot for the group or send it for review. Published totals exclude private drafts. Tied leaders share the award.</p>'+
      clubShare(state)+`<div class="club-grid">${seasons.map(clubAwardsView).join('')}</div>`;
    const belt=mode==='belt';
    return section(y+(belt?' · Traveling belt':' · Survival'))+
      `<p class="fine">Regular-season replay · ${belt?
        'Last season’s champion starts with the belt. Beat the holder to take it. On a tie the holder keeps it.':
        'Everyone starts in. Each week the lowest remaining scorer drops out. Tied for last? Everyone stays in. Stop when one team remains.'} League standings stay unchanged.</p>
      <div class="club-grid">${seasons.map(belt?clubBeltView:clubSurvivalView).join('')}</div>`+review(seasons);
  };
  return `<div id="club">${title('League clubhouse','Game day')}
    <div class="club-controls">
      <div class="tabs club-modes">${tabs}</div>
      ${formatTabs('club',f,'/'+mode+'/'+y+(w?'/'+w:''))}
      <div class="club-dates">${choose('Season','club-year',years,y)}
      ${weeks.length?choose('Week','club-week',weeks.map(v=>[v,'Week '+v]),w):''}</div>
    </div>${seasons.length?content():empty('No seasons are available.')}</div>`;
}
function bindClub(f,mode,y,w){
  const root=$('club');
  if(!root)return;
  const state=clubState(f,mode,y,w);
  const base='club/'+state.f+'/'+state.mode+'/';
  const yr=$('club-year'),week=$('club-week');
  if(yr)yr.onchange=()=>{location.hash=base+yr.value;};
  if(week)week.onchange=()=>{location.hash=base+state.y+'/'+week.value;};
  if(!$('club-share')||!root.querySelector||!root.querySelectorAll)return;
  const status=$('club-status'),fallback=$('club-fallback');
  const buttons=()=>root.querySelectorAll('[data-club-key]');
  const fields=state.mode==='awards'?state.seasons.flatMap(s=>clubAwards.map(([k])=>$(clubVoteKey(s,k)))):[];
  const share=root.querySelector('[data-club-copy="share"]');
  if(share&&typeof navigator!=='undefined'&&navigator.share)share.hidden=false;
  function refresh(saved){
    for(const btn of buttons())btn.setAttribute('aria-pressed',String(clubRead(btn.dataset.clubKey)===btn.dataset.clubId));
    for(const s of state.seasons){
      const board=$('club-board-'+s.league);
      if(board)board.innerHTML=clubStandings(state.rows.filter(g=>g.league===s.league));
    }
    $('club-progress').textContent=clubProgress(state);
    fallback.hidden=true;
    status.textContent=saved?'Saved in this browser only.':'Storage unavailable. Copy your card before leaving.';
  }
  for(const field of fields)if(field)field.onchange=()=>refresh(clubSave(field.id,field.value));
  root.onclick=async e=>{
    const btn=e.target.closest('button');
    if(!btn)return;
    const {clubKey:key,clubId:id,clubCopy:action}=btn.dataset;
    if(key){
      const g=state.slate.find(g=>g.key===key&&!g.final&&(g.a===id||g.b===id));
      if(g)refresh(clubSave(key,clubMine(g)===id?'':id));
      return;
    }
    if(!action)return;
    if(action==='reset'){
      const keys=fields.map(v=>v.id).concat(state.slate.filter(g=>!g.final).map(g=>g.key));
      for(const v of fields)v.value='';
      refresh(keys.map(k=>clubSave(k,'')).every(Boolean));
      return;
    }
    const input=$('club-nickname');
    const nickname=input.value.trim().slice(0,32);
    const entries=clubEntries(state,nickname);
    if(!entries.length){status.textContent='Make a selection first.';return;}
    if(!nickname&&action==='json'){status.textContent='Enter a nickname for review.';input.focus();return;}
    const text=action==='json'?JSON.stringify(entries):clubText(entries);
    fallback.hidden=true;
    try{
      if(action==='share'){
        await navigator.share({text});
        status.textContent='Card shared.';
      }else{
        await navigator.clipboard.writeText(text);
        status.textContent='Copied to clipboard.';
      }
    }catch(error){
      if(error?.name==='AbortError')return;
      fallback.value=text;
      fallback.hidden=false;
      fallback.select();
      status.textContent='Copy the selected text below.';
    }
  };
}
