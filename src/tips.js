'use strict';

// Only the tip service is live. Sleeper data and editorial decisions remain in the snapshot.
const tipEndpoint='https://jetlag-insider.bengriffith.chatgpt.site/tips';
let wireReports=[],wireRevision=0,wireTimer,wireNotice=null,wireLoaded=false;
function wireReport(r){
  // Accept a narrow set of public fields. A submission cannot confirm or close a deal.
  const text=(s,n)=>typeof s==='string'&&s.length<=n&&s.trim().length>0;
  if(!r||!text(r.key,48)||!/^wire-[0-9a-f-]{36}$/.test(r.key)||!formats.includes(r.league)||
    !['tip','rejected'].includes(r.kind)||r.a===r.b||
    ![r.a,r.b].every(id=>valid(id)&&owners[id][r.league+'Active'])||
    !text(r.headline,100)||!text(r.body,500)||(r.byline!=null&&!text(r.byline,24))||
    !text(r.posted,24)||!Number.isFinite(Date.parse(r.posted))||new Date(r.posted).toISOString()!==r.posted||
    r.date!==r.posted.slice(0,10))return null;
  const {key,kind,league,a,b,headline,body,posted,date}=r;
  const report={key,kind,league,a,b,headline,body,posted,date};
  if(r.byline)report.byline=r.byline;
  if(kind==='tip'){
    if(r.status!=='rumored')return null;
    report.status='rumored';
    report.updated=date;
  }else{
    if(!text(r.toA,150)||!text(r.toB,150))return null;
    report.toA=r.toA;
    report.toB=r.toB;
  }
  return report;
}
function wireMerge(saved,live){
  const rows=new Map(saved.filter(r=>r.approved===true).map(r=>[r.key,r]));
  for(const r of live)if(!rows.has(r.key))rows.set(r.key,r);
  return [...rows.values()];
}
async function wireRequest(data){
  const response=await fetch(tipEndpoint,{
    credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',
    signal:AbortSignal.timeout(15000),
    ...(data?{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(data)}:{})
  });
  const body=await response.json();
  if(!response.ok){
    const err=Error('Tip service request failed');
    if([400,401,403,409,429].includes(response.status)&&typeof body?.error==='string')err.reason=body.error;
    throw err;
  }
  return body;
}
function syncInsider(page,f,section,id,key){
  if(typeof fetch!=='function')return;
  clearTimeout(wireTimer);
  const revision=++wireRevision;
  const home=page==='home';
  if(!home&&(page!=='insider'||section==='submit'||section==='ideas'))return;
  const tab=Object.hasOwn(insiderSections,section)?section:'feed';
  if(!valid(id)||(f!=='both'&&!owners[id][f+'Active']))id='all';
  const status=$('in-sync'),panel=$('in-reports');
  async function refresh(initial=false){
    if(revision!==wireRevision)return;
    if(initial||!document.hidden){
      const placeholder=!wireLoaded&&panel?.querySelector('.in-empty');
      if(placeholder){
        placeholder.hidden=true;
        status.hidden=false;
        status.textContent='Loading league tips…';
      }
      try{
        const {tips}=await wireRequest();
        if(revision!==wireRevision)return;
        const rows=tips.map(wireReport).filter(Boolean);
        wireLoaded=true;
        if(placeholder)placeholder.hidden=false;
        if(status)status.hidden=true;
        if(JSON.stringify(rows)!==JSON.stringify(wireReports)){
          wireReports=rows;
          if(home){
            const strip=$('in-strip');
            if(strip)strip.outerHTML=insiderStrip(f);
          }else if(panel)panel.innerHTML=insiderBrowse(f,tab,id,key);
        }
      }catch{
        if(status&&revision===wireRevision){
          if(placeholder)placeholder.hidden=false;
          status.hidden=false;
          status.textContent='Couldn’t refresh league tips. Showing saved reports. ';
          const retry=document.createElement('button');
          retry.type='button';retry.textContent='Try again';
          retry.onclick=()=>{clearTimeout(wireTimer);retry.disabled=true;refresh();};
          status.append(retry);
        }
      }
    }
    if(revision===wireRevision)wireTimer=setTimeout(refresh,60000);
  }
  refresh(true);
}
async function postInsiderTip(draft){
  const body=await wireRequest(draft);
  const tip=wireReport(body.tip);
  if(!tip||tip.kind!==draft.kind||tip.league!==draft.league)throw Error('Unexpected response');
  wireReports=[tip,...wireReports.filter(r=>r.key!==tip.key)];
  return {tip,duplicate:body.duplicate===true};
}
