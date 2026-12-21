import { validateInsider } from './insider.mjs';
import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const read=p=>readFile(p,'utf8');
const keys=['teams','leagueHistory','archive','current','postseason','lineups','boxes','office','community','editions','market'];
const data=Object.fromEntries(await Promise.all(keys.map(async key=>[key,JSON.parse(await read(`data/${key}.json`))])));
validateInsider(data);
const html=await read('src/index.html');
const load=async re=>Promise.all([...html.matchAll(re)].map(([,file])=>read('src/'+file)));
const css=(await load(/<link rel="stylesheet" href="\.\/([\w.-]+\.css)">/g)).join('\n');
const js=(await load(/<script src="\.\/([\w.-]+\.js)"><\/script>/g)).join('\n;\n');
if(!js||!css)throw Error('Missing site assets');
// Only deploy the fields used on the site. Sleeper account IDs stay out of the public build.
data.teams=data.teams.map(({id,owner,redraftActive,dynastyActive})=>({id,owner,redraftActive,dynastyActive}));
data.leagueHistory=data.leagueHistory.map(({year,league,results})=>({year,league,results}));
const json=JSON.stringify(data).replace(/</g,'\\u003c');
const out=html.replace(/(?:<link rel="stylesheet" href="\.\/[\w.-]+\.css">\s*)+/g,()=>`<style>${css}</style>\n`)
  .replace(/(?:<script src="\.\/[\w.-]+\.js"><\/script>\s*)+/g,()=>`<script id="snapshot" type="application/json">${json}</script>\n<script>${js}</script>\n`);
if(!out.includes('id="snapshot"')||out.includes('<script src=')||out.includes('<link rel="stylesheet"'))throw Error('Build is not standalone');
const target=process.argv[2]||'site/index.html';
await mkdir(dirname(resolve(target)),{recursive:true});
await writeFile(target,out);
if(!process.argv[2]){
  await writeFile('site/.nojekyll','');
  await cp('src/jet-lag.jpg','site/jet-lag.jpg');
  if(process.env.GITHUB_REPOSITORY?.toLowerCase()==='noahchrist/jetlagspreadsheet')await cp('CNAME','site/CNAME');
}
console.log(`Created ${target} (${Buffer.byteLength(out)} bytes)`);
