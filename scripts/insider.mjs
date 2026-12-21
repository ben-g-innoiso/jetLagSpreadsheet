// Only the editor's public copy belongs in community.insider. Refuse drafts,
// extra fields (including contact details), and unverifiable completions.
export function validateInsider({community,teams,current,archive}){
  const {insider:entries=[]}=community;
  if(!Array.isArray(entries))throw Error('Expected an Insider list');
  const keys=new Set(),closed=new Set();
  const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&
    Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v);
  const text=(v,n)=>typeof v==='string'&&v.length>0&&v===v.trim()&&v.length<=n&&!/\d{16,}/.test(v);
  for(const r of entries){
    const reject=msg=>{throw Error('Insider entry '+(keys.size+1)+' · '+msg);};
    if(r?.approved!==true)reject('Editorial approval required');
    const tip=r.kind==='tip',done=r.status==='done';
    const allowed=['approved','key','kind','league','a','b','date','headline','body','byline',
      ...(tip?['status','updated',...(done?['tradeId']:[])]:['toA','toB'])];
    if(Object.keys(r).some(k=>!allowed.includes(k)))reject('Unexpected field');
    if(!tip&&r.kind!=='rejected')reject('Unknown section');
    if(typeof r.key!=='string'||!/^[-a-z0-9]{1,48}$/.test(r.key)||keys.has(r.key)||
        ['all','rumored','confirmed','dead','done'].includes(r.key))reject('Missing, reserved or duplicate story key');
    if(!['redraft','dynasty'].includes(r.league)||r.a===r.b||
        ![r.a,r.b].every(id=>teams.some(t=>t.id===id&&t[r.league+'Active'])))reject('Check league and owners');
    if(!validDate(r.date)||!text(r.headline,100)||!text(r.body,500)||
        ('byline' in r&&!text(r.byline,24)))reject('Check public copy');
    if(tip){
      if(!['rumored','confirmed','dead','done'].includes(r.status)||!validDate(r.updated)||r.updated<r.date)reject('Check status and dates');
      if(done){
        const trade=[...current.seasons,...archive].filter(s=>s.league===r.league)
          .flatMap(s=>s.trades).find(t=>t.id===r.tradeId);
        if(!trade||typeof r.tradeId!=='string'||closed.has(trade.id)||trade.date<r.date||trade.date>r.updated||
            !trade.got[r.a]||!trade.got[r.b])reject('Check the completed trade, teams and timeline');
        closed.add(trade.id);
      }
    }else if(!text(r.toA,150)||!text(r.toB,150))reject('Both sides of a rejected offer are required');
    keys.add(r.key);
  }
}
