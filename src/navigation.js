'use strict';

// The two levels below the masthead share the original routes. Each view has one home.
function navigation(page,f,x,y,z,q,extra){
  const league=f==='redraft'?'redraft':'dynasty';
  const officeModes=league==='dynasty'?['picks','needs','class','tenure']:['build','drops','undrafted'];
  const modes={
    analytics:['power','luck','scoring','swap'],charts:Object.keys(chartsModes),
    assets:['tree','grades','player'],office:[...officeModes,'wire','review','moves'],
    offseason:Object.keys(offseasonMenus[league]),museum:Object.keys(museumTabs)
  };
  const mode=page==='analytics'?analyticsState(f,y,z,q).mode:
    modes[page]?.includes(y)?y:modes[page]?.[0];
  const key=mode?page+'/'+mode:page==='team'?'owners':page;
  const player=page==='players'&&Object.hasOwn(boxes.players,y)?y:'';
  let asset=player?assetKey(playerName(player)):'';
  if(key==='assets/player'&&z){
    try{asset=decodeURIComponent(z);}catch{asset='';}
  }
  const matching=asset&&!player?Object.keys(boxes.players).filter(k=>assetKey(playerName(k))===asset):[];
  const pid=player||(matching.length===1?matching[0]:'');
  const hasMode=['offseason','office','analytics','charts','legends'].includes(page)||key==='assets/grades';
  const rawYear=hasMode||page==='club'||page==='museum'&&['cards','room','yearbook','names'].includes(mode)?z:
    page==='players'||page==='team'||page==='compare'?null:y;
  const seasonYear=/^\d{4}$/.test(rawYear)&&+rawYear<=year&&+rawYear>=2015?Number(rawYear):'all';
  const yr=seasonYear==='all'?year:seasonYear;
  const rawOwner=page==='team'||page==='compare'?x:
    ['draft','trades','verdicts','network','insider','wrapped'].includes(page)||key==='museum/ratings'?z:
    hasMode||['match','cross','double','rewind','box','race','preview'].includes(page)||
    ['museum/yearbook','museum/cards','museum/names'].includes(key)?q:'';
  const [first,other]=String(rawOwner||'').split('~');
  const id=valid(first)?first:'all';
  const pair=id!=='all'&&valid(other)&&id!==other?id+'~'+other:id;
  const withOwner=id==='all'?'':'/'+id;
  const week=['match','scores','recaps','preview','box','cross','double','rewind','race'].includes(page)&&
    Number.isInteger(+z)&&+z>=1&&+z<=18?'/'+Number(z):'';
  const dealId=key==='assets/tree'?z:key==='offseason/trees'?extra:page==='verdicts'?q:'';
  const deal=dealId&&deals.find(t=>t.id===dealId&&inFormat(t,f));
  const path=(p,...args)=>[p,f,...args].join('/');
  const statTool=m=>path('analytics',m,yr,m==='swap'?pair:id);
  const chart=m=>path('charts',m,yr,id);
  const officeTool=(m,l=league)=>`office/${l}/${m}/${yr}/${id}`;
  const off=(m,l='dynasty')=>`offseason/${l}/${m}/${yr}${withOwner}`;
  const museum=m=>path('museum',m);
  const game=p=>path(p,yr)+week+(week?withOwner:'');
  const gameLinks=[
    ['My Week',game('cross')],['Standings',path('standings')],['Scores',path('scores',yr)+week,
      [['Weekly scores',path('scores',yr)+week],['Box scores',game('box')]]],
    ['Matchups',game('match'),[['Matchup center',game('match')],['Previews',game('preview')],['Doubleheader',game('double')]]],
    ['Weekly',path('recaps',yr)+week,[['Recaps',path('recaps',yr)+week],['Clubhouse',path('club','picks',yr)]]],
    ['Playoffs',path('playoffs',yr),[['Playoff field',path('playoffs',yr)],['Odds',game('race')],['Rewind',game('rewind')]]]
  ];
  const tree=path('assets','tree')+(deal?'/'+deal.id:'');
  const groups=[
    ['Home',[['Home',path('home')]]],
    ['Game Day',gameLinks],
    ['Teams',[
      ['Owners',path('owners')],['Compare',id==='all'?path('compare'):`compare/${id}/${valid(other)?other:id==='noah'?'bennyg':'noah'}/${f}`],
      ['GM ratings',museum('ratings')+withOwner],
      ['Outlook',f==='redraft'?officeTool('build'):off('window'),[['Dynasty windows',off('window')],['Team grades',off('grades')],['Needs',officeTool('needs','dynasty')],
        ['Evolution',off('evolution')],['Tenure',officeTool('tenure','dynasty')],['Redraft build',officeTool('build','redraft')]]],
      ['Roster moves',officeTool('moves'),[['Move log',officeTool('moves')],['Season FAAB',officeTool('wire')],
        ['Redraft all-time',off('wire','redraft')],['Drops',officeTool('drops','redraft')],['Undrafted',officeTool('undrafted','redraft')]]]
    ]],
    ['Trades',[
      ['Insider',path('insider','feed',id)],['Deals',path('trades',seasonYear,pair)],
      ['Grades',path('verdicts',seasonYear,id),[['Trade records',path('verdicts',seasonYear,id)],['Recipient points',officeTool('review')]]],
      ['Partners',path('network',seasonYear,pair)],
      ['Trade trees',tree,[['Asset history',tree],
        ['Dynasty returns',`offseason/dynasty/trees/${yr}/${id}`+(deal?.league==='dynasty'?'/'+deal.id:'')]]]
    ]],
    ['Draft',[
      ['Draft room',path('draft',seasonYear,id)],['Grades',path('assets','grades',seasonYear,id)],
      ['Future picks',off('picks'),[['By owner',off('picks')],['By year',officeTool('picks','dynasty')]]],
      ['Rookies',officeTool('class','dynasty'),[['Classes',officeTool('class','dynasty')],['Hit rates',off('rookies')]]],
      ['Redraft',off('board','redraft'),[['Draft board',off('board','redraft')],['What-if',off('whatif','redraft')],['Tendencies',off('tendencies','redraft')]]],
      ['Mock draft',off('mock',league)]
    ]],
    ['Stats',[
      ['Rankings',statTool('power'),[['Power rankings',statTool('power')],['Expected wins',statTool('luck')],['Weekly scoring',statTool('scoring')]]],
      ['Schedule',chart('schedule'),[['Schedule grid',chart('schedule')],['Swap schedules',statTool('swap')]]],
      ['Charts',chart('matrix'),[['Performance matrix',chart('matrix')],['Career trends',chart('career')],['Activity',chart('activity')]]],
      ['Lineups',path('lineups',yr)],
      ['Players',path('players'),[['Game logs',path('players')+(pid?'/'+encodeURIComponent(pid):'')],
        ['Draft & trade history',path('assets','player')+(asset?'/'+encodeURIComponent(asset):'')]]]
    ]],
    ['Museum',[
      ['Trophy room',museum('room')],['Seasons',path('history',seasonYear),[['Final standings',path('history',seasonYear)],
        ['Yearbooks',path('museum','yearbook',seasonYear,id)],['Timeline',museum('timeline')]]],
      ['Records',path('records'),[['Record book',path('records')],['Hall of Fame & Shame',path('hall')]]],
      ['Legends',path('legends')],['Wrapped',path('wrapped',yr)+withOwner],
      ['Exhibits',museum('ask'),[['Ask Jet Lag',museum('ask')+withOwner],['Trivia',museum('trivia')],['Owner cards',museum('cards')],
        ['Posters',museum('posters')],['Team names',museum('names')],['Rivalry trophies',museum('trophies')]]]
    ]]
  ];
  const matches=([,href])=>{
    const [p,,sub]=href.split('/');
    return (modes[p]?p+'/'+sub:p)===key;
  };
  const selected=item=>item[2]?item[2].some(matches):matches(item);
  const current=groups.find(([,items])=>items.some(selected));
  const link=([label,href],on)=>`<a href="#${esc(href)}"${on?' aria-current="page"':''}>${esc(label)}</a>`;
  const main=groups.map(group=>{
    const [label,items]=group;
    const start=items[0][1].split('/')[0];
    return link([label,path(start)],group===current);
  }).join('');
  const shortcuts=[...gameLinks.slice(0,3),gameLinks[5]];
  const items=page==='home'?shortcuts:current?.[1]||[];
  const item=items.find(selected);
  const tools=item?.[2]||[];
  const row=(list,cls,label,active)=>list.length?
    `<div class="${cls} wrap" role="navigation" aria-label="${label}">${list.map(t=>link(t,active(t))).join('')}</div>`:'';
  const secondary=row(items,'section-nav',page==='home'?'Shortcuts':current?.[0],selected)+row(tools,'tool-nav','Views',matches);
  return {main,secondary,heading:tools.find(matches)?.[0]||item?.[0]};
}

function renderNavigation(...args){
  const {main,secondary,heading}=navigation(...args);
  $('nav').innerHTML=main;
  $('sectionNav').innerHTML=secondary;
  return heading;
}
