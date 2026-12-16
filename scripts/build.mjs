import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const files=['teams','leagueHistory','archive','current'];
const read=p=>readFile(p,'utf8');
const data=Object.fromEntries(await Promise.all(files.map(async k=>[k,JSON.parse(await read(`data/${k}.json`))])));
const target=process.argv[2];
if(target){
  const html=await read('src/index.html'),css=await read('src/style.css'),js=await read('src/app.js');
  // The downloadable copy does not need owner account IDs or avatar paths.
  data.teams=data.teams.map(({id,owner,redraftActive,dynastyActive})=>({id,owner,redraftActive,dynastyActive}));
  data.leagueHistory=data.leagueHistory.map(({year,league,results})=>({year,league,results}));
  const json=JSON.stringify(data).replace(/</g,'\\u003c');
  const out=html.replace('<link rel="stylesheet" href="./style.css">',()=>`<style>${css}</style>`)
    .replace('<script src="./app.js"></script>',()=>`<script id="snapshot" type="application/json">${json}</script>\n<script>${js}</script>`);
  await mkdir(dirname(resolve(target)),{recursive:true});
  await writeFile(target,out);
  console.log('Created self-contained preview',target);
}else{
  await mkdir('site/data',{recursive:true});
  for(const path of ['index.html','style.css','app.js'])await cp(`src/${path}`,`site/${path}`);
  for(const k of files)await cp(`data/${k}.json`,`site/data/${k}.json`);
  console.log('Preview ready in site/');
}
