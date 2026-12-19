import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildMarket} from '../scripts/market.mjs';
import {tradeQuotes} from '../scripts/trade-quotes.mjs';

const seasons=[{league:'dynasty',year:2023,draft:{9228:3,9856:4}},{league:'redraft',year:2023,draft:{9229:13}}];
const board=(asOf='2026-12-17T13:01:35Z')=>({
  asOf,format:'sf_dynasty',passTd:'4pt',tep:'std',total:100,offset:0,
  rankings:Array.from({length:100},(_,i)=>({id:String(9207+i),rank:i+1,position:'QB',positionRank:i+1,value:1000-i}))
});

test('store only drafted Dynasty players, preserve full-market ranks, reuse dated snapshots',async()=>{
  const calls=[];
  const saved=await buildMarket(seasons,d=>{calls.push(d);return board(d);});
  assert.deepEqual(calls,[undefined,'2023-05-21','2026-09-01']);
  assert.equal(saved.latest.asOf,'2026-12-17');
  for(const snapshot of [saved.latest,saved.drafts[2023],saved.preseason]){
    assert.deepEqual(snapshot.players,{'9228':['QB',22,22,979]});
  }
  const next=await buildMarket(seasons,d=>{assert.equal(d,undefined);return board('2026-12-24');},saved);
  assert.equal(next.latest.asOf,'2026-12-24');
  assert.deepEqual(next.drafts,saved.drafts);
  const spring=await buildMarket(seasons,d=>board(d||'2027-05-31'),saved);
  assert.equal(spring.preseason,undefined);
});

test('reject incomplete, stale, mismatched or ambiguous quotes before writing a snapshot',async()=>{
  const previous=await buildMarket(seasons,board);
  const before=structuredClone(previous);
  for(const change of [b=>b.total++,b=>b.format='non_sf_dynasty',b=>b.passTd='6pt',b=>b.tep='tep',
    b=>b.asOf='2026-02-30',b=>b.asOf='2026-12-16',b=>b.rankings[0].value=null,
    b=>b.rankings[0].id='9228',b=>b.rankings[0].positionRank=0]){
    const data=board();
    change(data);
    await assert.rejects(buildMarket(seasons,()=>data,previous));
    assert.deepEqual(previous,before);
  }
  await assert.rejects(buildMarket(seasons,()=>board()),/Unexpected market date/);
  await assert.rejects(buildMarket(seasons,()=>{throw Error('Offline');},previous),/Offline/);
});

const history=[{league:'dynasty',year:2025,draft:[[15,2,'next','Sample WR','WR','origin']],
  trades:[{id:'tx01',date:'2025-05-11',got:{original:['Sample QB'],other:[[2025,2,'origin'],[2026,1,'seat']]}}]},
  {league:'redraft',year:2025,trades:[{id:'ignore',date:'2025-10-01',got:{}}]}];
const moves=[{league:'dynasty',year:2025,moves:[{id:'tx01',type:'trade',adds:['9228']}]}];
const response=queries=>({total:queries.length,results:queries.map(q=>{
  const prices=list=>({assets:list.map(id=>id==='9228'?{id,found:false,value:0}:{id,value:327,found:true,asOf:q.date})});
  return {...q,sideA:prices(q.sideA),sideB:prices(q.sideB)};
})});
const requestPrices=(get,cache={})=>tradeQuotes(history,moves,'2025-12-18',{2025:'2025-05-10'},cache,get);

test('quotes pool public assets by day, cache the past and refresh unused picks',async()=>{
  const calls=[];
  const load=batch=>{calls.push(...batch);return response(batch);};
  const data=await requestPrices(load);
  assert.deepEqual(calls.map(q=>q.date),['2025-05-10','2025-12-18']);
  assert.doesNotMatch(JSON.stringify(calls),/origin|tx01|seat|Sample|other/);
  assert.equal(data.history['2025-05-11']['9228'],null);
  assert.deepEqual(data.history['2025-05-11']['pick:2025:2.03'],[327,'2025-05-10']);
  assert.deepEqual(data.future,{'pick:2026:1':[327,'2025-12-18']});
  calls.length=0;
  assert.deepEqual(await requestPrices(load,data),data);
  assert.deepEqual(calls.map(q=>q.date),['2025-12-18']);
  const earlier=await tradeQuotes(history,moves,'2025-12-18',{2025:'2025-05-20'},{},load);
  assert.equal(earlier.history['2025-05-11']['pick:2025:2.03'],undefined);
  assert.deepEqual(earlier.history['2025-05-11']['pick:2025:2'],[327,'2025-05-10']);
});

test('reject lookahead, stale, corrupt, incomplete or mismatched batch prices',async()=>{
  for(const change of [
    r=>r.teams=10,r=>r.passTd='6pt',r=>r.sideA.assets.pop(),
    r=>r.sideA.assets[0].id='unknown',r=>r.sideB.assets[0].value=0,
    r=>r.sideB.assets[0].asOf='2025-05-11',r=>r.sideB.assets[0].asOf='2025-04-22'
  ]){
    await assert.rejects(requestPrices(batch=>{
      const payload=response(batch);
      change(payload.results[0]);
      return payload;
    }));
  }
  await assert.rejects(requestPrices(()=>({total:0,results:[]})),/Incomplete quote batch/);
});
