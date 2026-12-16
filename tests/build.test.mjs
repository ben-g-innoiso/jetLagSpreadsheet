import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import vm from 'node:vm';

test('Pages artifact contains the two leagues with no runtime requests or account metadata',t=>{
  const temp=mkdtempSync(join(tmpdir(),'jet-lag-build-'));
  t.after(()=>rmSync(temp,{recursive:true,force:true}));
  const dest=join(temp,'index.html');
  execFileSync(process.execPath,['scripts/build.mjs',dest]);
  const html=readFileSync(dest,'utf8');
  assert.doesNotMatch(html,/<script src=|<link rel="stylesheet"|fetch\(|https?:\/\/api\.sleeper/);
  const image='https://bgriff26.github.io/jetLagSpreadsheet/jet-lag.jpg';
  assert.ok(html.includes(`property="og:image" content="${image}"`));
  assert.ok(html.includes(`name="twitter:image" content="${image}"`));
  assert.match(html,/property="og:description" content="[^"]+"/);
  assert.equal(readFileSync('src/jet-lag.jpg').readUInt16BE(),0xffd8);
  const raw=html.match(/<script id="snapshot" type="application\/json">([\s\S]*?)<\/script>/)[1];
  assert.doesNotMatch(raw,/sleeperUserId|sleeperLeagueId/);
  const data=JSON.parse(raw);
  assert.deepEqual(data.current.seasons.map(s=>s.league).sort(),['dynasty','redraft']);
  const code=html.match(/<script>([\s\S]*?)<\/script>/g);
  assert.equal(code.length,1);
  new vm.Script(code[0].slice(8,-9));
});
