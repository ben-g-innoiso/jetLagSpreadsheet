'use strict';

// Use scores through this week only, so an old recap never spoils the next game.
function issue(s,w){
  const week=s.games.filter(([v])=>v===w).map(([,a,b,x,y])=>x>=y?{a,b,x,y}:{a:b,b:a,x:y,y:x});
  if(!week.length)return;
  const scores=week.flatMap(({a,b,x,y})=>[[a,x],[b,y]]).sort((a,b)=>b[1]-a[1]);
  const logs=new Map(scores.map(([id])=>[id,{id,w:0,l:0,t:0,pts:0,run:0}]));
  for(const [v,a,b,x,y] of s.games.slice().sort((a,b)=>a[0]-b[0])){
    if(v>w)break;
    for(const [id,p,q] of [[a,x,y],[b,y,x]]){
      const r=logs.get(id);
      r[p>q?'w':p<q?'l':'t']++;
      r.pts+=Math.round(p*100);
      r.run=p===q?0:p>q?Math.max(0,r.run)+1:Math.min(0,r.run)-1;
    }
  }
  const board=[...logs.values()].sort((a,b)=>2*(b.w-a.w)+b.t-a.t||b.pts-a.pts);
  const closest=week.slice().sort((p,q)=>(p.x-p.y)-(q.x-q.y))[0];
  const top=week.slice().sort((p,q)=>q.x-p.x)[0];
  const heartbreaker=week.filter(m=>m.x>m.y).sort((p,q)=>q.y-p.y)[0];
  const streak=board.slice().sort((a,b)=>Math.abs(b.run)-Math.abs(a.run))[0];
  const rank=id=>board.findIndex(p=>p.id===id)+1;
  const margin=closest.x-closest.y;
  const lines=[
    ['Top score',top.a,top.b,top.x===top.y?`A tie at ${fixed(top.x)}`:`${name(top.a)} puts up ${fixed(top.x)}`,
      top.x===top.y?`${name(top.a)} and ${name(top.b)} finish level.`:`${name(top.b)} scored ${fixed(top.y)}. ${name(top.a)} ends Week ${w} at ${wl(logs.get(top.a))}, ranked #${rank(top.a)}.`],
    ['Closest call',closest.a,closest.b,margin?`${name(closest.a)} by ${fixed(margin)}`:'Dead even',
      `${name(closest.a)} ${fixed(closest.x)} · ${name(closest.b)} ${fixed(closest.y)}.`],
  ];
  if(heartbreaker){
    const beaten=scores.filter(([id,p])=>p<heartbreaker.y).length;
    lines.push(['Toughest loss',heartbreaker.b,heartbreaker.a,`${name(heartbreaker.b)} scores ${fixed(heartbreaker.y)} in defeat`,
      `Enough to beat ${beaten} of ${scores.length-1} opponents, but ${name(heartbreaker.a)} scored ${fixed(heartbreaker.x)}.`]);
  }
  if(Math.abs(streak.run)>1){
    lines.push([streak.run>0?'On a roll':'Cold streak',streak.id,null,`${name(streak.id)} ${streak.run>0?'wins':'loses'} ${Math.abs(streak.run)} straight`,
      `Now ${wl(streak)} with ${fixed(streak.pts/100)} points through Week ${w}.`]);
  }else{
    const last=week.slice().sort((p,q)=>q.x-q.y-p.x+p.y)[0];
    lines.push(['Widest gap',last.a,last.b,`${fixed(last.x-last.y)} points`,`${name(last.a)} ${fixed(last.x)} · ${name(last.b)} ${fixed(last.y)}.`]);
  }
  return {board,lines};
}
function recapPanel(s,w){
  const result=issue(s,w);
  if(!result)return '';
  const {board,lines}=result;
  const {league:l,year:y}=s;
  const notes=(current.notes||[]).filter(n=>n.league===l&&n.year===y&&n.week===w);
  const adjusted=(s.adjustments||[]).some(([v])=>v<=w);
  return `<section class="edition">${section(season(s),`analytics/${l}/scoring/${y}`,'Scoring chart →')}
    ${adjusted?review([s]):''}
    ${notes.map(n=>`<blockquote class="box">${esc(n.text)}<small>— ${esc(n.author)}</small></blockquote>`).join('')}
    <div class="issue-grid">${lines.map(([label,a,b,headline,body])=>
      `<a href="#${b?`compare/${a}/${b}/${l}`:`team/${a}/${l}`}"><span class="kicker">${label}</span><h3>${headline}</h3><p>${body}</p></a>`).join('')}</div>
    ${weekly(s,w)}
    <details class="box rewind"><summary>Standings after Week ${w}</summary><p class="fine">Sorted by wins plus half credit for ties, then points. See Playoffs for the official field.</p>
    ${table(['#','Owner','Record','Points'],board.map((r,i)=>tr(i+1,owner(r.id,l),wl(r),fixed(r.pts/100))))}</details></section>`;
}
function recapState(f,y,w){
  const years=yearOptions(f);
  y=years.some(([v])=>v===Number(y))?Number(y):years[0][0];
  const selected=snapshots.filter(s=>inFormat(s,f)&&s.year===y);
  const last=Math.min(...selected.map(s=>s.through));
  w=Number.isInteger(Number(w))&&Number(w)>0&&Number(w)<=last?Number(w):last;
  return {y,w,years,selected,last};
}
function recapsView(f,seasonYear,week){
  const {y,w,years,selected,last}=recapState(f,seasonYear,week);
  return title('Regular season · '+y,'Week '+w+' recap','The scores, streaks and standings as they looked that week.')+
    `<div class="issue-tools">${formatTabs('recaps',f,`/${y}/${w}`)}${choose('Season','issueYear',years,y)}
     ${choose('Week','issueWeek',Array.from({length:last},(_,i)=>[last-i,`Week ${last-i}`]),w)}
     <button id="copyRecap" class="nav-action">Copy recap</button></div>
     <div id="shareStatus" role="status"></div>`+
    selected.map(s=>recapPanel(s,w)).join('');
}
function bindRecaps(f,seasonYear,week){
  const {y,w,selected}=recapState(f,seasonYear,week);
  if(!$('issueYear'))return;
  $('issueYear').onchange=$('issueWeek').onchange=()=>{ location.hash=`recaps/${f}/${$('issueYear').value}/${$('issueWeek').value}`; };
  $('copyRecap').onclick=async()=>{
    const text=`Jet Lag Football · ${y} Week ${w}\n`+selected.map(s=>{
      const sheet=document.createElement('div');
      sheet.innerHTML=issue(s,w).lines.map(([,a,b,h,t])=>`${h} — ${t}`).join('\n');
      return `\n${labels[s.league]}\n${sheet.textContent}`;
    }).join('\n');
    try{
      await navigator.clipboard.writeText(text);
      $('shareStatus').textContent='Recap copied. Ready for the group chat.';
    }catch{
      $('shareStatus').innerHTML='<label>Copy this recap<textarea readonly rows="7"></textarea></label>';
      const field=$('shareStatus').querySelector('textarea');
      field.value=text;
      field.select();
    }
  };
}
