'use strict';

// Use a player's recorded weeks in this league, including bench and zeroes.
// Empty slots, missing rows and weeks on the wire carry no observation.
function insiderPool(b,through){
  const pool=new Map();
  for(const week of b.weeks.slice(0,through)){
    const seen=new Set();
    for(const row of Object.values(week||{}))for(const [pid,pts] of row){
      const pos=boxes.players[pid]?.[1];
      if(!['QB','RB','WR','TE'].includes(pos)||!Number.isFinite(pts)||seen.has(pid))continue;
      seen.add(pid);
      const v=pool.get(pid)||{pid,pos,total:0,weeks:0,value:market?.latest?.players?.[pid]?.[3]};
      v.total+=Math.round(100*pts);
      v.weeks++;
      v.rate=Math.round(v.total/v.weeks);
      pool.set(pid,v);
    }
  }
  return pool;
}
function insiderLineup(slots,roster){
  const lineup=bxSeat(slots,roster.slice().sort((a,b)=>b.rate-a.rate));
  return lineup?{starters:lineup,total:sum(lineup,p=>p.rate)}:null;
}
function insiderGap(league,a,b){
  const x=league==='dynasty'?a.value:a.rate,y=league==='dynasty'?b.value:b.rate;
  if(!Number.isFinite(x)||!Number.isFinite(y)||Math.min(x,y)<=0)return null;
  return Math.abs(x-y)/Math.max(x,y);
}
function insiderIdeas(league){
  const s=officeData(league,year),box=boxSeason(league,year);
  if(!s?.rosters||!box?.weeks||!s.through)return [];
  const slots=box.slots.filter(k=>!['K','DEF'].includes(k));
  const pool=insiderPool(box,s.through);
  const grades=league==='dynasty'?dynastyGrades(s):[];
  const clubs=Object.entries(s.rosters).map(([id,pids])=>{
    const roster=pids.map(pid=>pool.get(pid)).filter(p=>p?.weeks>=4);
    const outlook=grades.find(g=>g.id===id)?.outlook;
    return {id,roster,outlook,base:insiderLineup(slots,roster)};
  }).filter(c=>c.base!=null);
  const ideas=[];
  for(const [i,a] of clubs.entries())for(const b of clubs.slice(i+1)){
    const prior=deals.filter(t=>t.league===league&&t.got[a.id]&&t.got[b.id]).length;
    let best;
    for(const x of a.roster)for(const y of b.roster){
      if(x.pos===y.pos||Math.min(x.rate,y.rate)<500)continue;
      const gap=insiderGap(league,x,y);
      if(gap==null||gap>.2)continue;
      const makeSide=(c,send,get)=>{
        const after=insiderLineup(slots,c.roster.map(p=>p===send?get:p));
        if(!after||after.total<=c.base.total)return null;
        return {id:c.id,outlook:c.outlook,send,get,before:c.base.total,gain:after.total-c.base.total,original:c.base.starters,revised:after.starters};
      };
      const left=makeSide(a,x,y);
      if(!left)continue;
      const right=makeSide(b,y,x);
      if(!right)continue;
      const sides=[left,right];
      // Favor two-sided gains and fair prices. Give a small bonus to familiar
      // partners and to deals which fit each Dynasty team's window.
      const fit=sides.filter(v=>['Building','Retool'].includes(v.outlook)?
        v.get.value>v.send.value:['Contender','Win now'].includes(v.outlook)&&v.gain>=100).length;
      const score=left.gain+right.gain+Math.min(left.gain,right.gain)-500*gap+20*Math.min(3,prior)+25*fit;
      if(!best||score>best.score)best={league,sides,gap,prior,score,through:s.through};
    }
    if(best)ideas.push(best);
  }
  return ideas.sort((a,b)=>b.score-a.score);
}

const insiderSections={feed:'Around the league',ideas:'Trade ideas',tracker:'Rumor tracker',rejected:'Hall of Shame'};
const insiderStatus={rumored:'Rumored',confirmed:'Confirmed',done:'Done deal',dead:'Dead'};
const insiderDealLink=t=>`#verdicts/${t.league}/all/all/${t.id}`;
const insiderInvolves=(id,...ids)=>id==='all'||ids.includes(id);
const insiderDate=r=>r.updated||r.date;
function insiderReports(f,id,kind){
  return wireMerge(community.insider||[],wireReports).filter(r=>r.kind===kind&&
    inFormat(r,f)&&insiderInvolves(id,r.a,r.b)).sort((a,b)=>
      insiderDate(b).localeCompare(insiderDate(a))||(b.posted||'').localeCompare(a.posted||''));
}
function insiderStrip(f){
  const tip=insiderReports(f,'all','tip')[0];
  return `<a id="in-strip" class="in-strip" href="#insider/${f}"><b>Jet Lag Insider</b><span>${tip?insiderStatus[tip.status]+' · '+esc(tip.headline):'Trade ideas, league rumors and rejected offers'}</span><strong>Read →</strong></a>`;
}
function insiderArt(a,b){
  const helmet=(id,flip)=>`<div style="--field:${museumPalette(id).field};--trim:${museumPalette(id).trim}">
    <svg viewBox="-10 -8 420 318" aria-hidden="true">${museumHelmet(id,flip)}</svg><b>${name(id)}</b></div>`;
  return `<div class="in-art" aria-hidden="true">${helmet(a,false)}${helmet(b,true)}
    <svg viewBox="0 0 48 48"><path fill="none" stroke="currentColor" stroke-width="4" d="M5 18h36l-9-10m11 22H7l9 10"/></svg></div>`;
}
function insiderIdeaKey(r){
  return [r.league,year,...r.sides.flatMap(s=>[s.id,s.send.pid])].join('-');
}
function insiderQuestion(r){
  const [a,b]=r.sides;
  return `${esc(playerName(a.send.pid))} for ${esc(playerName(b.send.pid))}?`;
}
function insiderReason(r){
  const [a,b]=r.sides;
  const first=r.league==='dynasty'?
    `Their Dynasty market values are ${marketNumber(Math.abs(a.get.value-b.get.value))} points apart.`:
    `${name(a.id)} could upgrade at ${a.get.pos} while ${name(b.id)} adds a ${b.get.pos}.`;
  return `${first} Using this season’s averages, ${name(a.id)} gains ${fixed(a.gain/100)} points per week and ${name(b.id)} gains ${fixed(b.gain/100)}.`;
}
function insiderCredit(r){
  return r.league==='dynasty'&&market?.latest?.asOf?
    `<small class="in-prices">${marketCredit} · ${day(market.latest.asOf)}</small>`:'';
}
function insiderIdeaCard(r,id,featured=false,focused=false){
  const [a,b]=r.sides;
  const url=`#insider/${r.league}/ideas/${id}/${insiderIdeaKey(r)}`;
  const label=`<p class="in-meta"><strong>Model idea</strong> ${labels[r.league]} · Week ${r.through} · What if?</p>`;
  if(featured)return `<article class="box in-feature">${insiderArt(a.id,b.id)}
    <div class="in-copy">${label}<h2><a href="${url}">${insiderQuestion(r)}</a></h2>
    <p>${insiderReason(r)}</p>${insiderCredit(r)}<a class="in-more" href="${url}">See both lineups →</a></div></article>`;
  const side=v=>`<div style="--club:${museumPalette(v.id).field}">
    <small>${owner(v.id,r.league)} gets</small><h3>${bxLink(v.get.pid,r.league)}</h3>
    <small>${v.get.pos} · ${fixed(v.get.rate/100)} pts/wk · ${v.get.weeks} weeks</small>
    ${r.league==='dynasty'?`<small>${marketNumber(v.get.value)} market value</small>`:''}
    <b>+${fixed(v.gain/100)} pts/wk</b><small>Lineup ${fixed(v.before/100)} → ${fixed((v.before+v.gain)/100)}</small></div>`;
  return `<article class="box in-copy in-idea">${label}
    <h2>${focused?insiderQuestion(r):`<a href="${url}">${insiderQuestion(r)}</a>`}</h2>
    <div class="in-sides">${r.sides.map(side).join('')}</div>
    <p class="fine">${r.league==='dynasty'?`${(r.gap*100).toFixed(1)}% market gap · ${r.sides.map(v=>`<a href="#offseason/dynasty/grades/${year}/${v.id}">${name(v.id)} (${v.outlook})</a>`).join(' · ')}`:`${(r.gap*100).toFixed(1)}% gap in scoring averages`}</p>
    <p class="fine"><a href="#network/${r.league}/all/${a.id}~${b.id}">${r.prior} previous ${r.prior===1?'trade':'trades'} together</a> in ${labels[r.league]}.</p>
    ${insiderCredit(r)}${focused?'':`<a class="in-more" href="${url}">Open scenario →</a>`}</article>`;
}
function insiderLineupDetail(r){
  const {league}=r;
  const slots=boxSeason(league,year).slots.filter(k=>!['K','DEF'].includes(k));
  return r.sides.map(v=>{
    const before=v.original,after=v.revised;
    const changes=(from,to)=>to.filter(p=>!from.some(q=>q.pid===p.pid)).map(p=>esc(playerName(p.pid))).join(', ');
    const label=p=>`${bxLink(p.pid,league)} <b>${fixed(p.rate/100)}</b>`;
    return `<details class="box in-copy in-detail" open><summary>${name(v.id)} · Lineup comparison (+${fixed(v.gain/100)})</summary>
      <p class="fine"><b>In</b> · ${changes(before,after)}<br><b>Out</b> · ${changes(after,before)}</p>
      ${table(['Slot','Before','After'],slots.map((slot,i)=>tr(bxSlot(slot),label(before[i]),label(after[i]))))}
      <small>Average points per rostered week. Flex assignments can change.</small></details>`;
  }).join('');
}
function insiderMethod(f){
  return `<details class="box in-copy in-detail"><summary>How we pick trades</summary>
    <p>These are hypothetical swaps. They tell us nothing about private offers, talks or whether the deadline has passed.</p>
    <p>We test one-for-one swaps at different positions using the saved ${year} rosters. Each player needs four recorded regular-season weeks. Averages include bench weeks and recorded zeroes. Missing weeks are skipped.</p>
    <p>Both players must average at least five points. Both teams’ best eligible lineups must improve, including flex and superflex and excluding kickers and defenses. We use averages rounded to hundredths, without injury or schedule adjustments.</p>
    <p>Prices in Dynasty or scoring averages in Redraft must be within 20% of the higher figure. Each pair’s top swap favors gains for both sides and a smaller gap. Prior deals and fits with Dynasty team outlooks get small bonuses.</p>
    ${f==='redraft'?'':'<p>Dynasty uses the latest saved Superflex prices. Both players need a quote.</p>'}</details>`;
}
function insiderWire(f,id){
  const list=deals.filter(t=>t.year===year&&inFormat(t,f)&&insiderInvolves(id,...Object.keys(t.got)));
  return `<aside class="box in-wire"><h2>Trade wire <span>${year} · ${list.length}</span></h2>
    <small>Completed on Sleeper</small>
    ${list.slice(0,4).map(t=>`<a href="${insiderDealLink(t)}"><span class="in-meta">${labels[t.league]} · ${day(t.date)}</span>
      ${Object.entries(t.got).map(([k,items])=>`<span><b>${name(k)}</b> gets ${items.map(v=>esc(assetLabel(v))).join(', ')}</span>`).join('')}</a>`).join('')||`<p class="fine">No completed trades in this selection yet.</p>`}
    <a class="in-more" href="#verdicts/${f}/all/${id}/recent">All trade records →</a></aside>`;
}

function insiderReportCard(r,id,featured=false){
  const tip=r.kind==='tip',url=`#insider/${r.league}/${tip?'tracker':'rejected'}/${id}/${r.key}`;
  const deal=tip&&r.status==='done'&&deals.find(t=>t.id===r.tradeId&&t.league===r.league&&
    t.got[r.a]&&t.got[r.b]&&t.date>=r.date&&t.date<=r.updated);
  const label=tip?(r.status==='done'&&!deal?'Under review':insiderStatus[r.status]):'Rejected';
  return `<article class="box in-report ${featured?'in-feature':''}">${featured?insiderArt(r.a,r.b):''}
    <div class="in-copy"><p class="in-meta"><strong>${label}</strong> ${labels[r.league]} · ${day(insiderDate(r))}</p>
    <h2><a href="${url}">${esc(r.headline)}</a></h2>
    <small>${owner(r.a,r.league)} &amp; ${owner(r.b,r.league)} · Submitted by ${esc(r.byline||'Anonymous')}</small>
    ${tip?'':`<div class="in-sides">${[r.a,r.b].map((k,i)=>`<div style="--club:${museumPalette(k).field}"><small>${name(k)} would get</small>${esc(i?r.toB:r.toA)}</div>`).join('')}</div>`}
    <p>${esc(r.body)}</p>
    ${tip?`<small>First reported ${day(r.date)} · ${({rumored:'Unverified tip',confirmed:'A manager confirmed discussions',dead:'Talks ended',done:deal?'Completed on Sleeper':'Awaiting verification'})[r.status]}</small>`:''}
    ${deal?`<a class="in-more" href="${insiderDealLink(deal)}">See the completed deal →</a>`:''}</div></article>`;
}
function insiderSources(tips){
  const sources=new Map();
  for(const r of tips){
    if(!r.byline||r.byline.toLowerCase()==='anonymous'||!['done','dead'].includes(r.status))continue;
    const stats=sources.get(r.byline)||{done:0,dead:0};
    stats[r.status]++;
    sources.set(r.byline,stats);
  }
  const rows=[...sources].filter(([,s])=>s.done+s.dead>=2);
  return rows.length?`<section class="box in-copy in-detail"><h2>Insider track records</h2>
    <p class="fine">Public aliases with at least two closed tips in this selection. Open talks don’t count.</p>
    ${table(['Alias','Done','Dead','Hit rate'],rows.map(([by,s])=>tr(esc(by),s.done,s.dead,pct(s.done,s.done+s.dead))))}</section>`:'';
}
function insiderEmpty(f,id,rejected=false){
  return `<div class="box in-copy in-empty"><h3>${rejected?'No rejected offers published here yet.':'No tips published here yet.'}</h3>
    <p>${rejected?'Have an offer both sides are happy to laugh about? Share the packages and the story behind the rejection.':'Heard about a possible deal? Use the league code to post it here. Leave your byline blank to stay anonymous.'}</p>
    <a class="in-more" href="#insider/${f}/submit/${id}/${rejected?'rejected':'tip'}">${rejected?'Share a rejected offer':'Send a tip'} →</a></div>`;
}
function insiderBrowse(f,tab,id,key){
  const tips=insiderReports(f,id,'tip');
  const link=k=>`#insider/${f}/${k}/${id}`;
  if(tab==='rejected'||tab==='tracker'){
    const rejected=tab==='rejected',rows=rejected?insiderReports(f,id,'rejected'):tips;
    const filter=!rejected&&Object.hasOwn(insiderStatus,key)?key:'all';
    const focused=rows.find(r=>r.key===key);
    if(focused)return `<a class="in-back" href="${link(tab)}">← All ${rejected?'rejected offers':'reports'}</a>${insiderReportCard(focused,id,true)}`;
    const visible=filter==='all'?rows:rows.filter(r=>r.status===filter);
    return `<h2>${rejected?'Rejected Trade Hall of Shame':'Rumor tracker'}</h2>
      <p class="in-deck">${rejected?'The offers that got a hard pass. Both managers must agree to share the terms.':'Rumored means an unverified tip. Confirmed means a manager acknowledged talks. A done deal needs a matching Sleeper trade. Dead means talks ended.'}</p>
      ${rejected?'':`<div class="in-chips">${Object.entries({all:'All',...insiderStatus}).map(([k,v])=>`<a href="${link(tab)}/${k}" ${filter===k?'aria-current="true"':''}>${v} · ${k==='all'?tips.length:tips.filter(r=>r.status===k).length}</a>`).join('')}</div>`}
      ${visible.length?`<div class="in-grid">${visible.map(r=>insiderReportCard(r,id)).join('')}</div>`:
        rows.length?empty(`No reports with this status. <a href="${link(tab)}">Clear filter</a>`):insiderEmpty(f,id,rejected)}
      ${rejected?'':insiderSources(tips)}`;
  }
  const byLeague=formats.filter(l=>f==='both'||l===f).map(l=>insiderIdeas(l).filter(r=>insiderInvolves(id,...r.sides.map(v=>v.id))));
  const ideas=byLeague.flat().sort((a,b)=>b.score-a.score);
  const noFits=empty(`No swaps meet both teams’ lineup and value checks in this selection. <a href="#insider/both/ideas/all">See all trade ideas</a>`);
  if(tab==='ideas'){
    const focus=ideas.find(r=>insiderIdeaKey(r)===key);
    const intro=`<p class="in-deck">Hypothetical swaps based on saved rosters and weekly averages. No offer or negotiation is implied.</p>`;
    if(focus)return `<a class="in-back" href="${link(tab)}">← All trade ideas</a>
      <div class="in-columns"><div>${insiderIdeaCard(focus,id,false,true)}${intro}${insiderLineupDetail(focus)}${insiderMethod(f)}</div>
      ${insiderWire(f,id)}</div>`;
    return `<h2>Trade ideas</h2>${intro}${key?empty('That scenario is no longer in the saved matchups.'):''}
      ${ideas.length?`<div class="in-grid">${ideas.map(r=>insiderIdeaCard(r,id)).join('')}</div>`:noFits}${insiderMethod(f)}`;
  }
  const lead=tips[0];
  const main=lead?insiderReportCard(lead,id,true):ideas.length?insiderIdeaCard(ideas[0],id,true):noFits;
  const others=byLeague.map(rows=>rows.find(r=>lead||r!==ideas[0])).filter(Boolean);
  return `<div class="in-columns"><div>${main}
    ${section('Around the league',link('tracker').slice(1),'Rumor tracker →')}
    ${tips.length?tips.slice(1,3).map(r=>insiderReportCard(r,id)).join('')||`<p class="fine">You’re caught up. The latest report is above.</p>`:insiderEmpty(f,id)}
    </div>${insiderWire(f,id)}</div>
    ${others.length?section('Trade ideas',link('ideas').slice(1),'All scenarios →')+
      `<p class="in-deck">Hypothetical swaps using saved lineups. No talks or offers are implied.</p><div class="in-grid">${others.map(r=>insiderIdeaCard(r,id)).join('')}</div>`:''}
    ${insiderMethod(f)}`;
}

function insiderForm(f,id,kind){
  const league=f==='redraft'||(f==='both'&&id!=='all'&&!owners[id].dynastyActive)?'redraft':'dynasty';
  const options=insiderManagers(league);
  return `<div class="in-columns in-intake"><form id="in-form" class="box in-copy" autocomplete="off">
    <h2>Send a tip</h2>
    <p class="fine">Your story goes public as soon as you post. Trade rumors start as unverified.</p>
    <fieldset id="in-fields">
    <div class="in-fields">${choose('Story type','in-kind',[['tip','Trade rumor'],['rejected','Rejected offer']],kind)}
    ${choose('League','in-league',formats.map(l=>[l,labels[l]]),league)}
    ${choose('First manager','in-a',options,id)}${choose('Second manager','in-b',options,'')}</div>
    <div id="in-terms" class="in-fields" hidden>
      <label><span id="in-first">First manager</span> would get<input id="in-toA" maxlength="150"></label>
      <label><span id="in-second">Second manager</span> would get<input id="in-toB" maxlength="150"></label>
    </div>
    <label>Headline<input id="in-headline" required maxlength="100" placeholder="Who’s on the move?"></label>
    <label>What happened?<textarea id="in-body" required maxlength="500" rows="4" placeholder="Stick to what you know firsthand."></textarea></label>
    <label>Public alias (optional)<input id="in-byline" maxlength="24" placeholder="Anonymous"></label>
    <label>League code<input type="password" autocomplete="off" required id="in-code" maxlength="32" autocapitalize="characters" spellcheck="false" aria-describedby="in-code-help"></label>
    <small id="in-code-help">Use the code shared with league members. It stays off the public report.</small>
    <label class="in-consent"><input type="checkbox" id="in-permission" required><span>I have permission to post these details publicly.</span></label>
    <label class="in-consent" id="in-both" hidden><input type="checkbox" id="in-bothConsent"><span>Both managers agreed to publish the terms of this rejected offer.</span></label>
    <button id="in-post" class="in-btn" type="submit">${kind==='rejected'?'Post rejected offer':'Post rumor'}</button>
    </fieldset>
    <p role="status" id="in-status" class="fine" aria-live="polite"></p>
    </form>
    <aside class="box in-copy in-guide"><h3>What gets posted?</h3>
      <p>Anyone can read the headline, story, league and managers. Leave your alias blank to appear as <b>Anonymous</b>.</p>
      <p>Keep it to trade talk. Leave out screenshots, private messages, links, contact details and account IDs.</p>
      <p>Tips go straight to the Rumor tracker. Rejected offers go to the Hall of Shame. Only a completed Sleeper trade can count as a done deal.</p>
      <a class="in-more" href="#insider/${f}/tracker/${id}">View rumor tracker</a></aside></div>`;
}
function insiderManagers(l){
  return [['','Choose…'],...active.filter(t=>t[l+'Active']).map(t=>[t.id,t.owner])];
}
function insiderView(f,section,id,key){
  const tab=Object.hasOwn(insiderSections,section)||section==='submit'?section:'feed';
  const submitting=tab==='submit';
  if(!valid(id)||(f!=='both'&&!owners[id][f+'Active']))id='all';
  const filter=tab==='tracker'&&Object.hasOwn(insiderStatus,key)?'/'+key:'';
  const opts=f==='both'?ownerChoices(true):[['all','All owners'],...insiderManagers(f).slice(1)];
  const submitKind=tab==='rejected'||(submitting&&key==='rejected')?'rejected':'tip';
  const notice=wireNotice&&wireNotice.key===key?wireNotice.message:'';
  wireNotice=null;
  return `<div class="insider">
    <div class="in-head"><div><h1>Jet Lag <em>Insider</em></h1><small>Trade desk · Rosters through ${day(current.asOf)}</small></div>
    ${submitting?'':`<a class="in-btn" href="#insider/${f}/submit/${id}/${submitKind}">Submit a tip</a>`}</div>
    <div class="in-nav">${Object.entries(insiderSections).map(([k,v])=>`<a href="#insider/${f}/${k}/${id}"${tab===k?' aria-current="page"':''}>${v}</a>`).join('')}</div>
    ${submitting?insiderForm(f,id,submitKind):`<div class="in-filters">${formatTabs('insider',f,'/'+tab+'/'+id+filter)}
      ${choose('Owner','in-owner',opts,id)}</div>${notice?`<p class="strip" role="status">${notice}</p>`:''}<p id="in-sync" class="fine" role="status" hidden></p><div id="in-reports">${insiderBrowse(f,tab,id,key)}</div>`}</div>`;
}
function bindInsider(){
  const select=$('in-owner'),form=$('in-form');
  if(select)select.onchange=()=>{
    const [,f,tab,,status]=location.hash.split('/');
    const filter=tab==='tracker'&&Object.hasOwn(insiderStatus,status)?'/'+status:'';
    location.hash=`insider/${formats.includes(f)?f:'both'}/${Object.hasOwn(insiderSections,tab)?tab:'feed'}/${select.value}${filter}`;
  };
  if(!form)return;
  const field=k=>$('in-'+k),value=k=>field(k).value.trim();
  const status=field('status');
  const update=()=>{
    status.textContent='';
    const rejected=value('kind')==='rejected';
    field('post').textContent=rejected?'Post rejected offer':'Post rumor';
    field('both').hidden=!rejected;
    field('bothConsent').required=rejected;
    if(!rejected)field('bothConsent').checked=false;
    field('terms').hidden=!rejected;
    for(const [key,label,side] of [['a','first','toA'],['b','second','toB']]){
      field(key).required=true;
      field(side).required=rejected;
      field(label).textContent=owners[value(key)]?.owner||(key==='a'?'First manager':'Second manager');
    }
    field('b').setCustomValidity(value('a')&&value('a')===value('b')?'Choose two different managers.':'');
    for(const k of ['headline','body','toA','toB','byline']){
      const el=field(k);
      el.setCustomValidity(el.required&&el.value&&!value(k)?'Enter some text.':'');
    }
  };
  field('league').onchange=()=>{
    for(const key of ['a','b']){
      const options=insiderManagers(value('league'));
      const prior=value(key);
      field(key).replaceChildren(...options.map(([id,label])=>new Option(label,id,false,id===prior)));
    }
    update();
  };
  form.oninput=e=>{
    if(!['permission','bothConsent','code'].includes(e.target.id.slice(3))){
      field('permission').checked=false;
      field('bothConsent').checked=false;
    }
    update();
  };
  update();
  form.onsubmit=async e=>{
    e.preventDefault();
    const fields=field('fields');
    if(fields.disabled)return;
    update();
    if(!form.reportValidity())return;
    const draft=Object.fromEntries(['kind','league','a','b','headline','body','byline','toA','toB','code']
      .filter(k=>value(k)&&(value('kind')==='rejected'||!['toA','toB'].includes(k))).map(k=>[k,value(k)]));
    draft.permission=field('permission').checked;
    if(draft.kind==='rejected')draft.bothConsent=field('bothConsent').checked;
    fields.disabled=true;
    status.textContent='Posting to Jet Lag Insider…';
    try{
      const {tip,duplicate}=await postInsiderTip(draft);
      if(!form.isConnected)return;
      field('code').value='';
      wireNotice={key:tip.key,message:duplicate?'Already posted. Here’s the original report.':'Posted to Jet Lag Insider.'};
      location.hash=`insider/${tip.league}/${tip.kind==='tip'?'tracker':'rejected'}/all/${tip.key}`;
    }catch(err){
      fields.disabled=false;
      status.textContent=err.reason||'Couldn’t confirm your post. Your text is still here. Try again and we’ll check for duplicates.';
      if(form.isConnected&&err.reason?.includes('Check your league code'))field('code').select();
    }
  };
}
