'use strict';

const museumTabs={room:'Trophy room',ask:'Ask Jet Lag',ratings:'GM ratings',yearbook:'Yearbooks',timeline:'Timeline',names:'Team-name graveyard',trophies:'Rivalry trophies',cards:'Trading cards',posters:'Matchup posters',trivia:'Trivia'};
const museumTeam=id=>owners[id]?.owner||id;
const museumYears=list=>[...new Set(list.map(s=>s.year))].sort((a,b)=>b-a);
const museumOptions=ids=>teams.filter(t=>ids.has(t.id)).map(t=>[t.id,t.owner]).sort((a,b)=>a[1].localeCompare(b[1]));
const museumUrl=(s,id='')=>'#museum/'+s.league+'/yearbook/'+s.year+(id?'/'+id:'');
const museumGame=(s,w,id)=>'#box/'+s.league+'/'+s.year+'/'+w+'/'+id;
const museumBracket=s=>'#playoffs/'+s.league+'/'+s.year+'/championship';
const museumLinks=items=>'<div class="mu-links">'+items.filter(Boolean).map(([url,label])=>'<a href="'+url+'">'+label+'</a>').join('')+'</div>';
const museumStar=(x,y,r)=>'<path transform="translate('+x+' '+y+') scale('+r/10+')" d="M0-10 2.5-3 10-3 4 1 6 9 0 4-6 9-4 1-10-3-2.5-3Z"/>';
function museumBooks(f){
  const done=completed.filter(s=>inFormat(s,f));
  const open=current.seasons.filter(s=>inFormat(s,f)&&s.standings?.length&&!done.some(t=>t.league===s.league&&t.year===s.year))
    .map(s=>({...s,live:true,results:s.standings.map(r=>({teamId:r.id,wins:r.w,losses:r.l,ties:r.t,regularSeasonRank:r.rank,points:r.pf}))}));
  return [...open,...done];
}
function museumFinal(s){
  const game=postseason?.seasons?.find(t=>t.league===s.league&&t.year===s.year)?.winners?.find(g=>g.place===1);
  return game?.a&&game.b&&game.winner&&Number.isFinite(game.x)&&Number.isFinite(game.y)?game:null;
}
function museumUpset(book,log){
  const ranks=Object.fromEntries(book.results.map(r=>[r.teamId,r.regularSeasonRank]));
  return (log?.games||[]).filter(g=>g[3]!==g[4]).map(([week,a,b,x,y])=>{
    if(x<y){[a,b]=[b,a];[x,y]=[y,x];}
    return {week,a,b,x,y,rank:ranks[a],other:ranks[b],gap:ranks[a]-ranks[b]};
  }).filter(g=>g.gap>0).sort((a,b)=>b.gap-a.gap||(b.x-b.y)-(a.x-a.y)||a.week-b.week)[0];
}
function museumMoment(head,main,copy,url,label){
  return '<div class="mu-moment">'+kicker(head)+'<h3>'+main+'</h3><p>'+copy+'</p><a href="'+url+'">'+label+' →</a></div>';
}
function museumPages(s,id){
  const l=s.league,y=s.year;
  const log=snapshots.find(t=>t.year===y&&t.league===l);
  const rows=s.results.slice().sort((a,b)=>(a.place||a.regularSeasonRank)-(b.place||b.regularSeasonRank));
  const champ=rows[0],final=museumFinal(s),g=museumUpset(s,log);
  const champId=champ.teamId,record=r=>wl({w:r.wins,l:r.losses,t:r.ties});
  const pick=log?.draft?.find(d=>d[0]===1);
  const count=t=>sum(Object.values(t.got),v=>v.length);
  const deal=log?.trades?.slice().sort((a,b)=>count(b)-count(a)||a.date.localeCompare(b.date))[0];
  const row=rows.find(r=>r.teamId===id);
  const points=rows.slice().sort((a,b)=>b.points-a.points)[0];
  const biggest=row&&log?.games?.filter(t=>t[1]===id||t[2]===id).map(([w,a,b,x,y])=>a===id?[w,b,x,y]:[w,a,y,x]).sort((a,b)=>b[2]-a[2])[0];
  const ranking=s.live?'Rank':'Finish';
  const score=final?name(final.a)+' '+fixed(final.x)+' · '+name(final.b)+' '+fixed(final.y):'';
  const label=s.live?'No. 1 through Week '+s.through:'Champion';
  const source=s.live?'#home/'+l:'#history/'+l;
  return '<article class="mu-book box"><div class="mu-cover">'+museumPennant(l,champId)+
    '<div>'+kicker(season(s)+(y===2021?'*':'')+' &nbsp;/&nbsp; '+label)+'<h2>'+owner(champId,l)+'</h2>'+
    '<p>'+(champ.teamName?esc(champ.teamName)+' · ':'')+record(champ)+' · No. '+champ.regularSeasonRank+' regular season</p>'+
    (s.live?'<p>Season in progress</p>':score?'<p><b>Title game</b> &nbsp; '+score+'</p>':'<p>Runner-up · '+name(rows[1]?.teamId)+' <small>Final score unavailable</small></p>')+
    (champ.finalsMVP?'<p><b>Finals MVP</b> &nbsp; '+esc(champ.finalsMVP)+'</p>':'')+
    museumLinks([[museumBracket(s),'Postseason'],[source,'Standings'],['#museum/'+l+'/cards/'+y+'/'+champId,'Trading card']])+'</div></div>'+
    (row?'<div class="mu-page">'+kicker('Owner page · '+season(s))+'<h3>'+owner(id,l)+(row.teamName?' &nbsp; / &nbsp; '+esc(row.teamName):'')+'</h3>'+
    '<p>'+ranking+' #'+(row.place||row.regularSeasonRank)+' · '+record(row)+' · '+fixed(row.points)+' PF</p>'+
    (biggest?'<p>Best week · <a href="'+museumGame(s,biggest[0],id)+'">Week '+biggest[0]+' vs '+name(biggest[1])+' · '+fixed(biggest[2])+'–'+fixed(biggest[3])+'</a></p>':'')+
    museumLinks([['#museum/'+l+'/cards/'+y+'/'+id,'Season card'],['#museum/'+l+'/names/all/'+id,'Former names'],log&&['#draft/'+l+'/'+y+'/'+id,'Picks'],log&&['#trades/'+l+'/'+y+'/'+id,'Trades']])+'</div>':'')+
    '<div class="mu-moments">'+museumMoment('Most points',name(points.teamId),fixed(points.points)+' points in the regular season.',source,'Standings')+
    (g?museumMoment('Biggest upset · W'+g.week,'No. '+g.rank+' '+name(g.a)+' over No. '+g.other+' '+name(g.b),fixed(g.x)+'–'+fixed(g.y)+' · Widest gap in regular-season rank, then winning margin.',museumGame(s,g.week,g.a),'Box score'):'')+
    (pick?museumMoment('First overall',esc(pick[3]),name(pick[2])+' picked the '+esc(pick[4])+' at No. 1.','#draft/'+l+'/'+y,'Draft board'):'')+
    (deal?museumMoment('Biggest trade · '+day(deal.date),Object.keys(deal.got).map(name).join(' &amp; '),Object.entries(deal.got).map(([k,v])=>name(k)+' got '+v.map(p=>Array.isArray(p)?p[0]+' R'+p[1]+' ('+name(p[2])+')':esc(p)).join(', ')+'.').join(' ')+' Most assets moved, earliest deal breaks ties.','#assets/'+l+'/tree/'+encodeURIComponent(deal.id),'Trade tree'):
      log?museumMoment('Trade desk','No trades recorded','No completed trades in this season’s log.','#trades/'+l+'/'+y,'Trade archive'):
      museumMoment('Archive note','Season totals only','Weekly scores, draft picks and trades are unavailable for this season.','#about','Coverage'))+'</div>'+
    '<details class="mu-roster"'+(row?'':' open')+'><summary>'+season(s)+' · '+rows.length+' owner pages</summary><div>'+
    rows.map(r=>'<a href="'+museumUrl(s,r.teamId)+'"><b>#'+(r.place||r.regularSeasonRank)+' '+name(r.teamId)+'</b> · '+record(r)+'<small>'+esc(r.teamName||fixed(r.points)+' PF')+'</small></a>').join('')+
    '</div></details></article>';
}
function museumYearbook(f,z,q){
  const list=museumBooks(f),years=museumYears(list);
  const y=years.find(v=>v===Number(z))||list.find(s=>!s.live)?.year||years[0];
  const books=list.filter(s=>s.year===y);
  const ids=new Set(books.flatMap(s=>s.results.map(r=>r.teamId)));
  const id=ids.has(q)?q:'all';
  if(!books.length)return empty('No season results recorded.');
  return '<div class="mu-controls">'+choose('Edition','mu-year',years.map(v=>[v,v+(list.some(s=>s.live&&s.year===v)?' · In progress':'')]),y)+
    choose('Owner page','mu-owner',[['all','Season overview'],...museumOptions(ids)],id)+
    '<a href="#museum/'+f+'/timeline">All seasons →</a></div>'+
    (y===2021?'<p class="fine">* The original records mark both 2021 seasons with an asterisk.</p>':'')+
    review(books)+'<div class="split">'+books.filter(s=>id==='all'||s.results.some(r=>r.teamId===id)).map(s=>museumPages(s,id)).join('')+'</div>';
}
function museumTimeline(f){
  const list=museumBooks(f);
  return section('League timeline','about','Rules &amp; score adjustments')+
    '<p class="fine">Each league counts separately. Debuts are first appearances in the season records.</p><div class="mu-timeline">'+
    museumYears(list).map(y=>'<section><h3>'+y+(y===2021?'*':'')+'</h3><div class="box">'+list.filter(s=>s.year===y).map(s=>{
      const old=list.filter(v=>v.league===s.league&&v.year<y),lead=s.results.find(r=>(s.live?r.regularSeasonRank:r.place)===1);
      const debut=s.results.filter(r=>!old.some(t=>t.results.some(b=>b.teamId===r.teamId))).map(r=>name(r.teamId));
      const strikes=old.filter(t=>t.results.some(r=>r.teamId===lead.teamId&&r.place===1)).length;
      const repeat=old.some(t=>t.year===y-1&&t.results.some(r=>r.teamId===lead.teamId&&r.place===1));
      const log=snapshots.find(t=>t.league===s.league&&t.year===y);
      return '<div>'+badge(s.league)+'<h3><a href="'+museumUrl(s)+'">'+name(lead.teamId)+(s.live?' leads through Week '+s.through:(repeat?' repeats':' wins')+' · title No. '+(strikes+1))+' →</a></h3>'+
        (!old.length?'<p>First recorded season · '+s.results.length+' teams</p>':debut.length?'<p>Debuts · '+debut.join(', ')+'</p>':'')+
        (s.live?'<a href="'+museumBracket(s)+'">Playoff bracket</a>':lead.finalsMVP?'<small>Finals MVP · '+esc(lead.finalsMVP)+'</small>':'')+
        (log?.adjustments?.length?'<a href="#about">'+log.adjustments.length+' commissioner adjustments</a>':'')+'</div>';
    }).join('')+'</div></section>').join('')+'</div><p class="fine">* Asterisk retained from the original records.</p>';
}
function museumNames(f,z,q){
  const list=completed.filter(s=>inFormat(s,f)),years=museumYears(list);
  const rows=list.flatMap(s=>s.results.filter(r=>r.teamName?.trim()).map(r=>({...r,league:s.league,year:s.year})));
  const ids=new Set(rows.map(r=>r.teamId));
  if(teams.some(t=>t.id===q))ids.add(q);
  const id=ids.has(q)?q:'all',y=years.includes(Number(z))?Number(z):'all';
  const groups=new Map();
  for(const r of rows){
    const key=[r.league,r.teamId,r.teamName.trim().toLowerCase()].join('/');
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(r);
  }
  const cards=[...groups.values()].filter(group=>(id==='all'||group[0].teamId===id)&&(y==='all'||group.some(r=>r.year===y)));
  const html=cards.map(group=>{
    const r=group[0],l=r.league;
    const last=list.find(s=>s.league===l).year;
    return '<article class="box mu-name">'+kicker(labels[l]+' · '+(r.year===last?'Latest edition':'Former name'))+'<h3>'+esc(r.teamName)+'</h3>'+owner(r.teamId,l)+
      '<div>'+group.map(v=>'<a href="'+museumUrl(v,v.teamId)+'">'+v.year+' · #'+v.place+'</a>').join('')+'</div></article>';
  }).join('');
  return section('Team-name graveyard')+'<p class="fine">Names as recorded in completed seasons. Each year links to that owner’s finish. Spelling changes get separate entries.</p>'+
    '<div class="mu-controls">'+choose('Owner','mu-owner',[['all','All owners'],...museumOptions(ids)],id)+choose('Appeared in','mu-year',[['all','All years'],...years.map(v=>[v,v])],y)+
    '<label>Search names<input type="search" id="mu-search" placeholder="Team or owner"></label></div><p class="fine" id="mu-count" role="status">'+cards.length+' names</p><div class="mu-gallery" id="mu-gallery">'+html+'</div>';
}

// Self-contained print artwork. All lettering and marks are generated from the saved records.
function museumPennant(l,id){
  const color=l==='dynasty'?'#62dfc6':'#ff9d57';
  return `<svg class="mu-flag" viewBox="0 0 140 176" aria-hidden="true">
    <path fill="${color}" d="M5 0h130v130l-65 39-65-39Z"/>
    <path fill="#102846" stroke="#fff6df" stroke-width="3" d="M12 0h116v126l-58 35-58-35Z"/>
    <g fill="${color}">${museumStar(42,28,8)+museumStar(70,22,10)+museumStar(98,28,8)}</g>
    <path fill="none" stroke="#f9c665" stroke-width="5" d="M45 54H26q0 32 31 32m38-32h19q0 32-31 32M70 97v18"/>
    <path fill="#ffce60" d="M42 45h56q0 53-28 58Q42 98 42 45Z M50 121l10-10h20l10 10z"/>
    <path fill="#fff1bb" d="M49 51h11q0 34 10 47-19-10-21-47Z"/>
    <path fill="#c67823" d="M91 51H81q0 34-11 47 19-10 21-47Z"/>
    <text x="70" y="142" fill="#fff6df" font-size="17" text-anchor="middle" font-weight="900">${esc(museumTeam(id).slice(0,3).toUpperCase())}</text></svg>`;
}
// Stable across roster order, formats and years. Field, trim, frame and optional helmet shell.
const museumPalettes={
  jeremy:    ['#11563b','#ffd526','#082e21'],
  joemass:   ['#006778','#d7a22a','#080a0b','#000000'],
  noah:      ['#095255','#61e4c6','#062c37'],
  connor:    ['#633815','#ffb43b','#321b0d'],
  gil:       ['#434199','#b6bcff','#1e1b4e'],
  david:     ['#9b213e','#ffabb7','#350f29'],
  chris:     ['#165495','#7ad6ff','#092442'],
  nihal:     ['#415522','#c6f76d','#16230d'],
  jaylos:    ['#b83e16','#ffad75','#421805'],
  doorhy:    ['#722b82','#f4a8ff','#32113d'],
  bennyg:    ['#153d74','#ffcb44','#081d38','#f8f2da'],
  tom:       ['#3f4f60','#d8e3f4','#18202b'],
  fuzzy:     ['#7e174e','#ff91cf','#340b23'],
  clay:      ['#762b1c','#ebc593','#321712'],
  tim:       ['#214bab','#a4ffef','#0c183f'],
  gerry:     ['#185531','#e2f6d8','#0a2c19'],
  hopkins:   ['#442571','#ffa263','#23133a'],
  naber:     ['#1c3445','#ff7769','#0a1c28'],
  krick:     ['#842624','#ffda73','#340e15'],
  rlts:      ['#38314b','#b2f574','#21172a'],
  pustelnik: ['#064f73','#ffb7dd','#08253e'],
  anthony:   ['#5a3446','#94e9ff','#2b1424'],
  tapia:     ['#34437e','#ff9383','#141e4b'],
  blazej:    ['#3d4845','#dbb8ff','#1b2424']
};
function museumPalette(id){
  const [field,trim,ink,shell=trim]=Object.hasOwn(museumPalettes,id)?museumPalettes[id]:['#183b62','#ffcc51','#081d38'];
  return {field,trim,ink,shell};
}
function museumHelmet(id,flip=false){
  const {field,trim,ink,shell}=museumPalette(id);
  const mark=museumTeam(id).split(' ').map(v=>v[0]).join('').slice(0,2).toUpperCase();
  return `<g stroke="${ink}" stroke-width="9" stroke-linejoin="round" stroke-linecap="round">
    <g transform="${flip?'translate(400 0) scale(-1 1)':''}">
    <path d="M51 192 Q41 222 72 232L157 269L247 256L304 152L264 112Z" fill="#152d4b"/>
    <path d="M35 203C-12 61 71 3 166 9Q281 16 309 128L233 137L247 224L209 269L139 258L134 222Z" fill="${shell}" stroke="${shell===trim?ink:trim}"/>
    <path stroke="none" fill="#16254e" opacity=".26" d="M28 128Q61 213 167 199Q174 241 235 222L207 263L143 252L137 217L38 198Z"/>
    <path d="M51 99Q79 30 166 32" stroke="#fff7dd" stroke-width="11" opacity=".68" fill="none"/>
    <path d="M182 15Q255 27 278 126L252 129Q246 54 182 15Z" fill="${shell===trim?field:trim}" stroke="none"/>
    <path d="M192 17Q254 43 266 126" stroke-width="6" fill="none"/>
    <path d="M232 138L312 128L309 147L236 155Z" fill="#fef4dc"/>
    <circle cx="199" cy="193" r="15" fill="#fff4dd"/><circle cx="199" cy="193" r="6" fill="#081c36" stroke="none"/>
    <path fill="none" stroke-width="16" d="M235 155L383 187L367 284L310 293L228 223M320 177L303 277M247 220L373 244"/>
    <path fill="none" stroke="${trim}" stroke-width="5" d="M235 153L383 185L367 282L310 291L228 221M320 175L303 275M247 218L373 242"/>
    <path d="M216 167L238 167L240 193L218 194Z" fill="#f8ebcb"/>
    <path d="M80 93L139 63L192 92L181 149L138 180L92 149Z" fill="${shell===trim?ink:field}" stroke="${shell===trim?'#fff4dd':trim}" stroke-width="5"/>
    </g>
    <text x="${flip?263:137}" y="143" fill="#fffaeb" text-anchor="middle" font-size="${mark.length>1?47:68}" font-weight="900" font-style="italic" stroke="none">${esc(mark)}</text>
    </g>`;
}
function museumType(copy,y,size,color='#fff4de',x=300,width=505){
  const text=String(copy).toUpperCase();
  const fit=Math.min(size,Math.floor(width/(text.length*.76)));
  return '<text text-anchor="middle" x="'+x+'" y="'+y+'" font-size="'+fit+'" font-weight="900" fill="'+color+'">'+esc(text)+'</text>';
}
function museumArt(label,body,{ink='#081d38',trim='#ffcc51'}={}){
  return `<svg id="mu-art" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(label)}" width="600" height="840" viewBox="0 0 600 840" font-family="Arial,Helvetica,sans-serif">
    <title>${esc(label)}</title>
    <defs><pattern id="mu-dots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.6" fill="#061833" opacity=".28"/></pattern></defs>
    <rect width="600" height="840" fill="#fff3d8"/><rect x="13" y="13" width="574" height="814" fill="${ink}"/>
    ${body}
    <path d="M30 32H570V808H30Z" stroke="#fff5df" fill="none" stroke-width="2"/>
    <g fill="${trim}">${[60,91,509,540].map(x=>museumStar(x,778,11)).join('')}</g>
    ${museumType('THIS LEAGUE.    /    JET LAG FOOTBALL',785,17,'#fff3d8',300,368)}</svg>`;
}
function museumCardArt(id,f,y,rows){
  const record={w:sum(rows,r=>r.wins),l:sum(rows,r=>r.losses),rings:rows.filter(r=>r.place===1).length};
  const palette=museumPalette(id),{field,trim}=palette,solo=rows.length===1&&y!=='all';
  if(rows.every(r=>r.league===rows[0].league))f=rows[0].league;
  const edition=y==='all'?'Career':y;
  const live=rows.some(r=>r.live);
  record.t=sum(rows,r=>r.ties||0);
  const detail=live?'Through Week '+Math.min(...rows.map(r=>r.through)):solo?(rows[0].teamName||'Regular season'):(record.rings?rows.filter(r=>r.place===1).map(r=>r.year+' '+labels[r.league]).join(' · '):'Best finish · #'+Math.min(...rows.map(r=>r.place)));
  const columns=[[record.t?'W–L–T':'W–L',wl(record)],[live?'Rank':solo?'Finish':'Titles',live?rows.map(r=>'#'+r.regularSeasonRank).join(' / '):solo?'#'+rows[0].place:record.rings],[solo?'Points':'Seasons',solo?fixed(rows[0].points):rows.length]];
  return museumArt(museumTeam(id)+' · '+labels[f]+' · '+edition+' trading card',`
    <path fill="${field}" d="M32 106H568V447L32 542Z"/>
    <path fill="${trim}" d="M32 360L568 242V285L32 417Z"/>
    <path fill="url(#mu-dots)" d="M32 240L568 105V447L32 542Z"/>
    <path d="M32 526L568 431V451L32 546Z" fill="#fff4de"/>
    <path d="M32 544L568 449" stroke="${trim}" stroke-width="6"/>
    ${museumType(edition+'  /  '+(f==='both'?'Both leagues':labels[f])+'  /  No. '+String(teams.findIndex(t=>t.id===id)+1).padStart(2,'0'),78,24)}
    <g transform="translate(77 115) rotate(-9 200 150) scale(1.08)">${museumHelmet(id)}</g>
    <g font-style="italic">${museumType(museumTeam(id),605,84)}</g>
    ${museumType(detail,639,24,trim)}
    <path d="M51 662H549M51 751H549M217 662V751M382 662V751" stroke="${trim}" stroke-opacity=".46" stroke-width="2"/>
    ${columns.map(([key,v],i)=>museumType(v,705,38,'#fff4de',134+i*166,150)+museumType(key,734,18,trim,134+i*166,150)).join('')}`,palette);
}
function museumPosterArt(a,b,f,log,match){
  const ca=museumPalette(a),cb=museumPalette(b);
  const w=log.filter(g=>g.x>g.y).length,l=log.filter(g=>g.x<g.y).length;
  const sub=match?season(match)+' · Week '+match.week+' · '+(match.posterKind||'Playoffs'):'Head to head · '+(f==='both'?'Both leagues':labels[f]);
  const score=log.length?w+' – '+l+(w+l<log.length?' · '+(log.length-w-l)+' tied':''):'No regular-season meetings';
  const last=log[0];
  return museumArt(museumTeam(a)+' vs '+museumTeam(b)+' · '+sub,`
    ${museumType(sub,86,26)}
    <path fill="${ca.field}" d="M32 113H568V184L32 408Z"/>
    <path fill="${cb.field}" d="M32 408L568 184V479L32 628Z"/>
    <path fill="url(#mu-dots)" d="M32 224L568 113V386L32 541Z"/>
    <path fill="#0a1f37" d="M32 367L568 156V220L32 432Z"/>
    <path d="M32 367L568 156" stroke="${ca.trim}" stroke-width="7"/>
    <path d="M32 432L568 220M32 629L568 480" stroke="${cb.trim}" stroke-width="7"/>
    <g font-style="italic">${museumType(museumTeam(a),198,87,'#fff9ed',227,370)}</g>
    <g transform="translate(32 235) rotate(-6 150 150) scale(.64)">${museumHelmet(a)}</g>
    <g transform="translate(309 217) rotate(6 125 140) scale(.64)">${museumHelmet(b,true)}</g>
    <path fill="#081d38" stroke="#fff6de" stroke-width="5" d="M252 379L359 361L339 436L235 452Z"/>
    <g font-style="italic">${museumType('VS',427,49)}${museumType(museumTeam(b),509,73,'#fff9ed',237,380)}</g>
    ${museumType('Regular season · '+(f==='both'?'Both leagues':labels[f]),641,22,'#ffcc51')}
    ${museumType(score,708,70)}
    ${museumType(last?'Latest · '+season(last)+' W'+last.week+' · '+fixed(last.x)+' – '+fixed(last.y):'No shared games archived',743,20)}`);
}
function museumStudio(art,key,copy){
  return '<div class="mu-studio box"><div class="mu-proof">'+art+'</div><div class="mu-spec">'+copy+
    '<div class="mu-actions"><button id="mu-png" data-file="'+key+'">Save PNG</button><a href="data:image/svg+xml;charset=utf-8,'+esc(encodeURIComponent(art))+'" download="'+key+'.svg">Save SVG</a><button id="mu-print">Print</button></div>'+
    '<small id="mu-feedback" role="status">PNG · 1,800 × 2,520 px &nbsp; / &nbsp; SVG · Vector artwork</small></div></div>';
}
function museumChampionCard(t){
  const {s,id,second,score,champ,g}=t,palette=museumPalette(id);
  const {field,trim}=palette;
  const result=score?fixed(score[0])+' – '+fixed(score[1]):'Defeated '+museumTeam(second.teamId);
  const [mvp,...stats]=(champ.finalsMVP||'Not recorded').split(' - ');
  const gold='#ffda77';
  const art=museumArt(season(s)+' champion · '+museumTeam(id),`
    <path fill="${field}" d="M32 102H568V367L300 442 32 367Z"/>
    <path fill="url(#mu-dots)" d="M32 102H568V367L300 442 32 367Z"/>
    <path fill="none" stroke="${trim}" stroke-width="8" d="M32 367L300 442 568 367"/>
    ${museumType(museumStamp(s)+'  /  '+labels[s.league]+' champion',81,36,gold)}
    <g transform="translate(127 121) rotate(-6 185 144) scale(.95)">${museumHelmet(id)}</g>
    <g fill="${gold}">${[77,523].map(x=>museumStar(x,219,22)+museumStar(x,277,13)).join('')}</g>
    <g font-style="italic">${museumType(museumTeam(id),508,68)}</g>
    ${museumType(champ.teamName||'',544,24,trim)}
    ${museumType(result,606,43,gold)}
    ${museumType(score?'vs. '+museumTeam(second.teamId):'Final score unavailable',637,23)}
    <path d="M80 656H520" stroke="${gold}"/>
    ${museumType('Finals MVP',684,17,gold)}
    ${museumType(mvp,720,30)}
    ${museumType(stats.join(' - '),746,18)}`,palette);
  return museumStudio(art,'jet-lag-champion-'+s.league+'-'+s.year+'-'+id,
    kicker('Championship card · '+museumStamp(s)+' '+labels[s.league])+
    '<h2>'+owner(id,s.league)+'</h2><p>'+esc(champ.teamName)+'</p><p>Finals MVP · '+esc(champ.finalsMVP||'Not recorded')+'</p>'+
    museumLinks([['#museum/'+s.league+'/room/'+s.year,'Trophy room'],g&&[museumGame(s,g.week,id),'Box score'],[museumUrl(s,id),'Yearbook']]));
}

function museumCards(f,z,q){
  const all=museumBooks(f);
  const years=museumYears(all);
  const y=years.includes(Number(z))?Number(z):'all';
  const pool=all.filter(s=>y==='all'?!s.live:s.year===y);
  const ids=new Set(pool.flatMap(s=>s.results.map(r=>r.teamId)));
  const id=[q,'bennyg',...ids].find(k=>ids.has(k));
  const unavailable=teams.some(t=>t.id===q)&&!ids.has(q);
  if(unavailable)ids.add(q);
  if(!id)return empty('Trading cards unlock after the first completed season.');
  const rows=pool.flatMap(s=>s.results.filter(r=>r.teamId===id).map(r=>({...r,year:s.year,league:s.league,live:s.live,through:s.through})));
  const live=rows.some(r=>r.live);
  const edition=y==='all'?'Career':y;
  const controls='<div class="mu-controls">'+choose('Edition','mu-year',[['all','Career'],...years.map(v=>[v,v+(all.some(s=>s.live&&s.year===v)?' · In progress':'')])],y)+choose('Owner','mu-owner',museumOptions(ids),unavailable?q:id)+'</div>';
  if(unavailable)return controls+empty('No season recorded for '+name(q)+' in this edition. Choose a different year, league or owner.');
  const title=rows.length===1&&rows[0].place===1&&y!=='all'&&museumTitles(f).find(t=>t.s.year===y&&t.id===id);
  if(title?.second)return controls+museumChampionCard(title);
  return controls+museumStudio(museumCardArt(id,f,y,rows),'jet-lag-'+f+'-'+y+'-'+id,kicker('Trading card · '+edition)+
      '<h2>'+owner(id,f)+'</h2><p>'+(live?'In progress. Ranks follow the order below.':'Regular-season wins and losses from completed seasons. Each league counts separately.')+'</p>'+
      '<div class="mu-sources">'+rows.map(r=>'<a href="'+museumUrl(r,id)+'"><b>'+season(r)+'</b> &nbsp; #'+(r.place||r.regularSeasonRank)+' · '+wl({w:r.wins,l:r.losses,t:r.ties})+' · '+fixed(r.points)+' PF</a>').join('')+'</div>'+
      museumLinks([['#team/'+id+'/'+f,'Owner profile'],['#museum/'+f+'/names/all/'+id,'Former names'],valid(id)&&['#museum/'+f+'/posters/'+id,'Matchup poster']]));
}
function museumPosters(f,z,q){
  const ids=new Set(active.map(t=>t.id));
  if(ids.size<2)return empty('Two owners are needed for a matchup.');
  const upcoming=(postseason?.seasons||[]).filter(s=>inFormat(s,f)).flatMap(s=>(s.winners||[]).filter(g=>g.a&&g.b&&!g.winner).map(g=>({...g,league:s.league,year:s.year})));
  const a=[z,upcoming[0]?.a,'bennyg',...ids].find(k=>ids.has(k));
  const b=[q,upcoming.find(g=>g.a===a)?.b,upcoming.find(g=>g.b===a)?.a,'noah',...ids].find(k=>ids.has(k)&&k!==a);
  const match=upcoming.find(g=>[g.a,g.b].includes(a)&&[g.a,g.b].includes(b));
  const log=pair(a,b,f);
  const controls=choose('First owner','mu-first',museumOptions(ids).filter(([k])=>k!==b),a)+
    '<a href="#museum/'+f+'/posters/'+b+'/'+a+'" aria-label="Swap owners">Swap</a>'+choose('Second owner','mu-second',museumOptions(ids).filter(([k])=>k!==a),b);
  return '<div class="mu-controls">'+controls+'</div>'+
    museumStudio(museumPosterArt(a,b,f,log,match),'jet-lag-'+f+'-'+a+'-vs-'+b,kicker('Matchup poster')+'<h2>'+name(a)+' vs '+name(b)+'</h2>'+
      '<p>Scores and series wins are shown in owner order.</p>'+museumLinks([['#compare/'+a+'/'+b+'/'+f,'Full rivalry'],match&&[museumBracket(match),'Playoff bracket']])+
      '<h3>Recent meetings</h3><div class="mu-sources">'+(log.length?log.slice(0,5).map(g=>'<a href="'+museumGame(g,g.week,a)+'"><b>'+season(g)+' W'+g.week+'</b> &nbsp; '+fixed(g.x)+' – '+fixed(g.y)+'</a>').join(''):'No shared regular-season games on file.')+'</div>')+
    (upcoming.length?section('Playoff posters')+museumLinks(upcoming.map(g=>['#museum/'+g.league+'/posters/'+g.a+'/'+g.b,season(g)+' · '+name(g.a)+' vs '+name(g.b)])):'');
}

function museumAwards(f){
  const pool=games.filter(g=>inFormat(g,f));
  const key=g=>[g.a,g.b].sort().join('/');
  const counts=new Map();
  for(const g of pool)counts.set(key(g),(counts.get(key(g))||0)+1);
  const definitions=[
    ['Photo Finish Cup','Smallest winning margin',g=>g.x===g.y?-Infinity:-Math.round(Math.abs(g.x-g.y)*100),n=>fixed(-n/100)+' pts'],
    ['Fireworks Bowl','Highest combined score',g=>Math.round((g.x+g.y)*100),n=>fixed(n/100)+' pts'],
    ['Ironman Shield','Most meetings',g=>counts.get(key(g)),n=>n+' games']
  ];
  return definitions.flatMap(([title,rule,metric,label])=>{
    const best=Math.max(...pool.map(metric));
    if(!Number.isFinite(best))return [];
    const seen=new Set(),winners=[];
    for(const g of pool)if(metric(g)===best&&!seen.has(key(g))){
      winners.push(g);seen.add(key(g));
    }
    return [{title,rule,label:label(best),winners}];
  });
}
function museumTrophies(f){
  const awards=museumAwards(f);
  const stories=typeof community==='undefined'?[]:(community?.rivalries||[]).filter(r=>formats.includes(r.league)&&inFormat(r,f)&&valid(r.a)&&valid(r.b)&&r.a!==r.b&&r.title);
  const rival=(a,b,l)=>museumLinks([['#compare/'+a+'/'+b+'/'+l,'Series'],['#museum/'+l+'/posters/'+a+'/'+b,'Poster']]);
  return section('Rivalry trophies','compare/bennyg/noah/'+f,'Compare any pair')+
    '<p class="fine">Museum awards for pairs, based on official regular-season games. Ties share the trophy. The most recent qualifying game is shown for each pair.</p>'+
    review(snapshots.filter(s=>inFormat(s,f)))+
    '<div class="mu-gallery">'+awards.map(t=>'<article class="box mu-cup"><div>'+icon('trophy')+kicker(t.rule)+'<h3>'+t.title+'</h3><strong>'+t.label+'</strong></div>'+
      t.winners.map(g=>'<div><b>'+name(g.a)+' &amp; '+name(g.b)+'</b><a href="'+museumGame(g,g.week,g.a)+'">'+season(g)+' W'+g.week+' · '+fixed(g.x)+' – '+fixed(g.y)+'</a>'+rival(g.a,g.b,f)+'</div>').join('')+'</article>').join('')+'</div>'+
    (awards.length?'':empty('No weekly scores available.'))+
    (stories.length?section('From the league')+'<div class="split">'+stories.map(r=>'<article class="box mu-page">'+kicker(labels[r.league]+' · '+name(r.a)+' vs '+name(r.b))+'<h3>'+esc(r.title)+'</h3><p>'+esc(r.story)+'</p>'+rival(r.a,r.b,r.league)+'</article>').join('')+'</div>':'');
}
function museumDeck(f){
  const list=completed.filter(s=>inFormat(s,f)),deck=[];
  for(const [i,s] of list.entries()){
    const champion=s.results.find(r=>r.place===1),final=museumFinal(s);
    const add=(prompt,id,answer,url=museumUrl(s,id))=>{
      const rest=s.results.filter(r=>r.teamId!==id).map(r=>r.teamId);
      if(!id||rest.length<3)return;
      const start=(i+deck.length*7)%rest.length;
      const options=rest.concat(rest).slice(start,start+3);
      options.splice((i*3+deck.length+1)%4,0,id);
      deck.push({edition:season(s),prompt,id,answer,url,options});
    };
    if(champion)add('Who won the championship?',champion.teamId,'The title went to '+esc(champion.teamName||museumTeam(champion.teamId))+'.');
    const row=s.results.find(r=>r.place===3);
    if(row?.teamName&&s.results.filter(r=>r.teamName===row.teamName).length===1)add('Who played as “'+esc(row.teamName)+'”?',row.teamId,'That team finished third.');
    const first=s.results.find(r=>r.regularSeasonRank===1);
    if(first)add('Who finished first in the regular season?',first.teamId,'Their regular-season record was '+first.wins+'–'+first.losses+'.');
    if(final&&final.x!==final.y)add('Who scored '+fixed(final.x)+' points in the title game?',final.a,name(final.a)+' faced '+name(final.b)+' in Week '+final.week+'.',museumBracket(s));
    const pick=snapshots.find(v=>v.year===s.year&&v.league===s.league)?.draft?.find(d=>d[0]===1);
    if(pick)add('Who took '+esc(pick[3])+' with the first pick?',pick[2],'The first pick was a '+esc(pick[4])+'.','#draft/'+s.league+'/'+s.year);
  }
  // Open with five different seasons and question types, then shuffle on replay.
  const opening=list.slice(0,5).map((s,i)=>{
    const choices=deck.filter(q=>q.edition===season(s));
    return choices[i%choices.length];
  }).filter(Boolean);
  return [...opening,...deck.filter(q=>!opening.includes(q))];
}
function museumQuestion(deck,index=0,score=0,picked=''){
  const q=deck[index];
  if(!q)return empty('No trivia available for this edition.');
  const last=index===deck.length-1;
  return kicker(q.edition+' &nbsp;/&nbsp; Question '+(index+1)+' of '+deck.length)+
    '<h2>'+q.prompt+'</h2><div class="mu-answers">'+q.options.map(id=>'<button data-answer="'+id+'"'+(picked?' disabled class="'+(id===q.id?'mu-correct':id===picked?'mu-wrong':'')+'"':'')+'>'+name(id)+(picked?(id===q.id?' ✓':id===picked?' ✕':''):'')+'</button>').join('')+'</div>'+
    '<div role="status"><b>'+(last&&picked?'Final score':'Score')+' · '+score+' / '+(index+Number(!!picked))+'</b>'+
    (picked?'<p>'+(picked===q.id?'Correct! ':'The answer was '+name(q.id)+'. ')+q.answer+' <a href="'+q.url+'">See the record</a></p>':'')+'</div>'+
    (picked?'<button id="mu-next">'+(last?'Play another round':'Next question →')+'</button>':'');
}
// Archive placements determine champions. A bracket is evidence for the score only.
function museumTitles(f){
  return completed.filter(s=>inFormat(s,f)).flatMap(s=>{
    const champ=s.results.find(r=>r.place===1),second=s.results.find(r=>r.place===2);
    if(!champ)return [];
    const id=champ.teamId,g=museumFinal(s);
    const verified=g&&g.winner===id&&[g.a,g.b].includes(id)&&[g.a,g.b].includes(second?.teamId);
    const score=verified?(g.a===id?[g.x,g.y]:[g.y,g.x]):null;
    return [{s,champ,second,id,score,g:verified?g:null,conflict:!!g&&!verified}];
  });
}

function museumCup(){
  const branch=Array.from({length:10},(_,i)=>`<g transform="rotate(${i*9-71} 160 126)">
    <path d="M160 239q-19-10-14-27 15 8 14 27m0 0q18-2 25-18-17 1-25 18"/></g>`).join('');
  return `<svg class="mu-gold" viewBox="0 0 320 283" aria-hidden="true">
    <defs>
      <linearGradient id="gold-cast"><stop stop-color="#9f5d15"/><stop offset=".13" stop-color="#f5b738"/><stop offset=".29" stop-color="#fff4bb"/><stop offset=".48" stop-color="#e9a42e"/><stop offset=".69" stop-color="#9b530f"/><stop offset=".91" stop-color="#ffda73"/><stop offset="1" stop-color="#c77b12"/></linearGradient>
      <linearGradient id="gold-lip" x2="0" y2="1"><stop stop-color="#fff4c4"/><stop offset=".55" stop-color="#f8c44a"/><stop offset="1" stop-color="#b6650e"/></linearGradient>
    </defs>
    <g fill="#efc576">${branch}<g transform="translate(320) scale(-1 1)">${branch}</g>
      ${museumStar(160,22,13)}${museumStar(124,30,8)}${museumStar(196,30,8)}</g>
    <g fill="none" stroke="url(#gold-lip)" stroke-width="10">
      <path d="M94 76Q43 44 61 97Q75 134 120 135M226 76Q277 44 259 97Q245 134 200 135"/>
    </g>
    <g fill="url(#gold-cast)" stroke="#ffd971" stroke-width="1.4">
      <path d="M145 146h30q-14 47 22 52h-74q36-5 22-52Z"/>
      <path d="M85 57H235Q230 154 160 160Q90 154 85 57"/>
      <path fill="#fff6c2" stroke="none" opacity=".42" d="M99 65H112Q110 124 145 148Q105 131 99 65"/>
      <rect x="80" y="49" width="160" height="13" rx="6" fill="url(#gold-lip)"/>
      <rect x="139" y="157" width="42" height="8" rx="4" fill="url(#gold-lip)"/>
      <rect x="117" y="197" width="86" height="9" rx="3"/>
      <path d="M108 207H212L222 248H98Z" fill="#0c2136"/>
      <rect x="119" y="214" width="82" height="26" rx="2" fill="url(#gold-lip)"/>
      <rect x="91" y="247" width="138" height="9" rx="3"/>
    </g>
    <g fill="#663709">${museumStar(160,105,25)}
    <text x="160" y="232" text-anchor="middle" font-size="14" font-weight="900" letter-spacing="1">JET LAG</text></g>
  </svg>`;
}

function museumRoomCover(list){
  const winners=new Set(list.map(t=>t.id));
  const repeats=[...winners].filter(id=>list.filter(t=>t.id===id).length>1);
  return `<div class="mu-hero"><div>${kicker('Jet Lag &nbsp; / &nbsp; League museum')}
    <h1>Trophy room</h1><div class="mu-counts">${stat('Titles',list.length)}${stat('Champions',winners.size)}${stat('Multi-title GMs',repeats.length)}</div></div>${museumCup()}</div>`;
}
const museumStamp=s=>s.year+(s.year===2021?'*':'');
function museumExhibit(t,list){
  const {s,id,champ,second,score,g}=t;
  const history=list.filter(v=>v.s.league===s.league&&v.id===id&&v.s.year<=s.year);
  const repeat=history.some(v=>v.s.year===s.year-1);
  const {field,trim}=museumPalette(id);
  const win=score?fixed(score[0])+' – '+fixed(score[1]):'';
  const record=wl({w:champ.wins,l:champ.losses,t:champ.ties});
  return `<article class="box mu-exhibit" style="--club:${field};--stripe:${trim}">
    <div class="mu-jacket"><div>${kicker(museumStamp(s)+' · '+labels[s.league]+' champion')}
      <h2>${owner(id,s.league)}</h2><p>${esc(champ.teamName)}</p></div>
      <svg viewBox="-12 -15 373 310" aria-hidden="true">${museumHelmet(id)}</svg></div>
    <div class="mu-plaque"><div><b>${repeat?'Back-to-back · ':''}${labels[s.league]} title #${history.length}</b>
      <span>${record} · #${champ.regularSeasonRank} in the regular season</span></div>
      <div><small>Championship${g?' · Week '+g.week:''}</small><strong>${name(id)} ${win||'over'} ${name(second?.teamId||'Unknown')}</strong>
      ${score?'':'<small>'+(t.conflict?'Bracket differs from archive. Score withheld.':'Final score unavailable')+'</small>'}</div>
      <div><small>Finals MVP</small><strong>${esc(champ.finalsMVP||'Not recorded')}</strong></div>
      ${museumLinks([g&&[museumGame(s,g.week,id),'Box score'],g&&[museumBracket(s),'Bracket'],[museumUrl(s,id),'Yearbook'],['#museum/'+s.league+'/cards/'+s.year+'/'+id,'Title card']])}
    </div></article>`;
}

function museumRoom(f,z){
  const list=museumTitles(f),years=museumYears(list.map(t=>t.s));
  if(!list.length)return empty('The first confirmed champion will appear here.');
  const y=years.includes(Number(z))?Number(z):years[0];
  const url=v=>'#museum/'+f+'/room/'+v;
  const winners=[...new Set(list.map(t=>t.id))].map(id=>{
    const titles=list.filter(t=>t.id===id);
    const finals=titles.length+list.filter(t=>t.second?.teamId===id).length;
    return {id,titles,finals};
  }).sort((a,b)=>b.titles.length-a.titles.length||b.finals-a.finals||name(a.id).localeCompare(name(b.id)));
  const scored=list.filter(t=>t.score);
  const margins=t=>Math.abs(Math.round(t.score[0]*100)-Math.round(t.score[1]*100));
  const closest=Math.min(...scored.map(margins));
  return `<div class="mu-years" aria-label="Championship year">${years.map(v=>`<a href="${url(v)}"${v===y?' aria-current="true"':''}>${museumStamp({year:v})}</a>`).join('')}</div>
    <div class="mu-showcase">${list.filter(t=>t.s.year===y).map(t=>museumExhibit(t,list)).join('')}</div>
    ${section('Championship wall','museum/'+f+'/timeline','League timeline →')}
    <p class="fine">All completed seasons. Open a title to revisit the final. ${years.includes(2021)?'The original league records mark 2021 with an asterisk.':''}</p>
    <div class="mu-wall">${winners.map(({id,titles,finals})=>`<article class="box">
      <div><span class="mu-rings">${icon('trophy')} ${titles.length}</span><h3>${owner(id,f)}</h3></div>
      <small>${finals} finals appearance${finals===1?'':'s'}</small>
      <div>${titles.map(({s})=>`<a href="${url(s.year)}">${museumStamp(s)} ${labels[s.league]}</a>`).join('')}</div></article>`).join('')}</div>
    ${scored.length?section('Closest recorded final'+(scored.filter(t=>margins(t)===closest).length>1?'s':''),'legends/'+f+'/runs','Title runs →')+
      scored.filter(t=>margins(t)===closest).map(({s,g,id,second,score})=>museumMoment(season(s),name(id)+' by '+fixed(closest/100),name(id)+' '+fixed(score[0])+' · '+name(second.teamId)+' '+fixed(score[1])+' · Scores available for '+scored.length+' of '+list.length+' finals.',museumGame(s,g.week,id),'Open box score')).join(''):''}
    ${museumLinks([['#museum/'+f+'/trophies','Rivalry trophies'],['#hall/'+f,'Hall of Fame &amp; Shame'],['#records/'+f,'Record book'],['#museum/'+f+'/trivia','Play trivia']])}`;
}

function museumView(format,mode,z,q){
  const f=formats.includes(format)?format:'both';
  const tab=Object.hasOwn(museumTabs,mode)?mode:'room';
  const validId=v=>teams.some(t=>t.id===v)?v:'all';
  let suffix='';
  if(['ask','ratings'].includes(tab))suffix='/'+validId(z);
  if(tab==='room'&&museumTitles(f).some(t=>t.s.year===Number(z)))suffix='/'+Number(z);
  if(tab==='posters')suffix='/'+validId(z)+'/'+validId(q);
  if(['cards','yearbook','names'].includes(tab))suffix='/'+(/^\d{4}$/.test(z)?Number(z):'all')+'/'+validId(q);
  const content={room:museumRoom,ask:(l,k,key)=>askView(l,k,key),ratings:(l,k)=>gmView(l,k),yearbook:museumYearbook,cards:museumCards,posters:museumPosters,timeline:museumTimeline,names:museumNames,trophies:museumTrophies,
    trivia:l=>'<section class="mu-quiz box" id="mu-quiz">'+museumQuestion(museumDeck(l).slice(0,5))+'</section>'};
  const exhibits=Object.entries(museumTabs);
  const primary=exhibits.slice(0,5),extra=exhibits.slice(5);
  const menu=(items,label)=>'<select aria-label="'+label+'">'+items.map(([k,v])=>'<option value="'+k+'"'+(k?'':' disabled')+(tab===k?' selected':'')+'>'+v+'</option>').join('')+'</select>';
  return (tab==='room'?museumRoomCover(museumTitles(f)):title('Jet Lag · Since 2015','League museum'))+
    '<div class="mu-tabs">'+primary.map(([key,label])=>'<a href="#museum/'+f+'/'+key+'"'+(key===tab?' aria-current="page"':'')+'>'+label+'</a>').join('')+
    menu([['','More exhibits'],...extra],'More exhibits')+menu(exhibits,'Museum exhibit')+'</div>'+
    formatTabs('museum',f,'/'+tab+suffix)+content[tab](f,z,q);
}
function museumDownload(button){
  const art=$('mu-art'),note=$('mu-feedback');
  if(!art||!note)return;
  const fail=()=>{note.textContent='PNG unavailable in this browser. Save SVG for the full artwork.';button.disabled=false;};
  try{
    const image=new Image();
    image.onerror=fail;
    image.onload=()=>{
      try{
        const canvas=document.createElement('canvas');
        canvas.width=1800;canvas.height=2520;
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
        const link=document.createElement('a');
        link.href=canvas.toDataURL('image/png');
        link.download=button.dataset.file+'.png';
        if(typeof wkOpenCard==='function')wkOpenCard(link.href,link.download,'Jet Lag museum artwork');
        else link.click();
        button.disabled=false;note.textContent='PNG ready · 1,800 × 2,520 px';
      }catch{fail();}
    };
    button.disabled=true;
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(art.outerHTML);
  }catch{fail();}
}
function bindMuseum(format,mode){
  if(typeof document==='undefined')return;
  const f=formats.includes(format)?format:'both';
  const tab=Object.hasOwn(museumTabs,mode)?mode:'room';
  const route=(a,b)=>{location.hash='museum/'+f+'/'+tab+'/'+encodeURIComponent(a.value)+'/'+encodeURIComponent(b.value);};
  for(const menu of document.querySelectorAll?.('.mu-tabs select')||[]){
    menu.onchange=()=>{if(menu.value)location.hash='museum/'+f+'/'+menu.value;};
  }
  const first=$('mu-first'),second=$('mu-second'),yr=$('mu-year'),who=$('mu-owner');
  if(first&&second)first.onchange=second.onchange=()=>route(first,second);
  if(yr&&who)yr.onchange=who.onchange=()=>route(yr,who);
  const search=$('mu-search'),gallery=$('mu-gallery'),counter=$('mu-count');
  if(search&&gallery&&counter)search.oninput=()=>{
    let n=0;
    for(const card of gallery.children){
      card.hidden=!card.textContent.toLowerCase().includes(search.value.trim().toLowerCase());
      if(!card.hidden)n++;
    }
    counter.textContent=n+' matching '+(n===1?'name':'names');
  };
  if(tab==='ask')bindAsk(f);
  const gm=$('gm-who');
  if(gm)gm.onchange=()=>{location.hash='museum/'+f+'/ratings/'+gm.value;};
  const print=$('mu-print'),png=$('mu-png');
  if(print)print.onclick=()=>window.print();
  if(png)png.onclick=()=>museumDownload(png);
  const quiz=$('mu-quiz');
  if(!quiz)return;
  const pool=museumDeck(f);
  if(!pool.length)return;
  let deck=pool.slice(0,5),index=0,score=0,picked='';
  quiz.onclick=e=>{
    const btn=e.target.closest('button');
    if(!btn||btn.disabled)return;
    if(btn.id==='mu-next'&&picked){
      picked='';
      if(++index===deck.length){
        index=score=0;
        for(let i=pool.length-1;i>0;i--){
          const j=Math.floor(Math.random()*(i+1));
          [pool[i],pool[j]]=[pool[j],pool[i]];
        }
        deck=pool.slice(0,5);
      }
    }else if(!picked&&deck[index].options.includes(btn.dataset.answer)){
      picked=btn.dataset.answer;
      if(picked===deck[index].id)score++;
    }else return;
    quiz.innerHTML=museumQuestion(deck,index,score,picked);
    quiz.querySelector?.(picked?'#mu-next':'button')?.focus();
  };
}
