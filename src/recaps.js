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
