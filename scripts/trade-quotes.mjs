// Data from Stats Guy Fantasy · https://statsguyfantasy.com/developers/docs
// Query a pool of public asset IDs per date. Never send owners, league IDs,
// transaction IDs, or the makeup of individual trades.
const format={format:'sf_dynasty',tep:'std',passTd:'4pt',teams:12};
const day=86400000;
const validDate=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&
  new Date(s).toISOString().slice(0,10)===s;
const previousDay=date=>new Date(Date.parse(date)-day).toISOString().slice(0,10);

async function request(trades){
  const response=await fetch('https://api.statsguyfantasy.com/api/v1/trades/evaluate/batch',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({trades}),
    signal:AbortSignal.timeout(30000)
  });
  if(!response.ok)throw Error('Trade quotes unavailable, HTTP '+response.status);
  return response.json();
}

function verifyQuote(a,id,date){
  if(a.id!==id||typeof a.found!=='boolean')throw Error('Mismatched market asset');
  if(!a.found)return null;
  if(!validDate(a.asOf)||a.asOf>date||Date.parse(date)-Date.parse(a.asOf)>14*day||
    !Number.isSafeInteger(a.value)||a.value<=0)throw Error('Invalid dated quote for '+id);
  return [a.value,a.asOf];
}

export async function tradeQuotes(archive,ledgers,latest,cutoff,saved={},get=request){
  const seasons=archive.filter(s=>s.league==='dynasty');
  const history={},future={},pool=new Map();
  function want(date,id,board){
    if(Object.hasOwn(board,id))return;
    if(!pool.has(date))pool.set(date,new Map());
    const assets=pool.get(date);
    if(!assets.has(id))assets.set(id,new Set());
    assets.get(id).add(board);
  }
  for(const season of seasons){
    const moves=ledgers.find(s=>s.league==='dynasty'&&s.year===season.year)?.moves;
    for(const t of season.trades){
      if(!validDate(t.date))throw Error('Missing trade date');
      const date=previousDay(t.date);
      if(date>latest)throw Error('Trade is newer than market snapshot');
      const board=history[t.date]??={...saved.history?.[t.date]};
      for(const move of moves.filter(m=>m.type==='trade'&&m.id===t.id)){
        for(const pid of move.adds)want(date,pid,board);
      }
      for(const v of Object.values(t.got).flat().filter(Array.isArray)){
        const [year,round,origin]=v;
        if(year===2022)continue; // Startup slots have no comparable rookie price.
        const generic=`pick:${year}:${round}`;
        want(date,generic,board);
        const draft=seasons.find(s=>s.year===year);
        if(!draft){
          want(latest,generic,future);
        }else if(cutoff[year]&&date>=cutoff[year]){
          // The seat is certain once the league draft begins. Never use the
          // drafted player's identity or a future finish to price an earlier pick.
          const matches=draft.draft.filter(d=>d[1]===round&&d[5]===origin);
          if(matches.length===1){
            const slot=(matches[0][0]-1)%format.teams+1;
            want(date,generic+'.'+String(slot).padStart(2,'0'),board);
          }
        }
      }
    }
  }
  const queries=[];
  for(const [date,assets] of pool){
    const ids=[...assets.keys()].sort();
    for(let i=0;i<ids.length;i+=40){
      const chunk=ids.slice(i,i+40),mid=Math.ceil(chunk.length/2);
      // The endpoint needs two non-empty lists, even for one price.
      queries.push({...format,date,sideA:chunk.slice(0,mid),
        sideB:chunk.length>1?chunk.slice(mid):[chunk[0]==='4984'?'7564':'4984']});
    }
  }
  for(let i=0;i<queries.length;i+=25){
    const batch=queries.slice(i,i+25),payload=await get(batch);
    if(payload.total!==batch.length||payload.results?.length!==batch.length)throw Error('Incomplete quote batch');
    batch.forEach((query,j)=>{
      const result=payload.results[j];
      if(result.date!==query.date||Object.keys(format).some(k=>result[k]!==format[k]))throw Error('Wrong market settings or date');
      for(const side of ['sideA','sideB']){
        const rows=result[side]?.assets;
        if(rows?.length!==query[side].length)throw Error('Incomplete market list');
        query[side].forEach((id,index)=>{
          const quote=verifyQuote(rows[index],id,query.date);
          for(const board of pool.get(query.date).get(id)||[])board[id]=quote;
        });
      }
    });
  }
  if(Object.keys(future).length&&!Object.values(future).some(Boolean))throw Error('Missing all future pick prices');
  return {history,future};
}
