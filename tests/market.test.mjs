import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildMarket} from '../scripts/market.mjs';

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
