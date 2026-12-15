/* JNTUA Student Hub — complete official result archive.
   The scheduled repository snapshot is preferred; the official listing mirror is fallback. */
(()=>{"use strict";
const $=id=>document.getElementById(id);
const PORTAL="https://www.jntuacep.ac.in/results/";
const PROXY="https://r.jina.ai/http://www.jntuacep.ac.in/results/";
const SEMESTERS=["1-1","1-2","2-1","2-2","3-1","3-2","4-1","4-2"];
let all=[],activeReg="",activeSem="",searchText="";
const romanYear=n=>({I:1,II:2,III:3,IV:4})[String(n||"").toUpperCase()]||0;
function parseTitle(title,url){
 const t=String(title||"").replace(/\s+/g," ").trim();
 const reg=(t.match(/\b(R13|R15|R17|R19|R20|R21|R23|R25)\b/i)||[])[1]?.toUpperCase()||"Other";
 const multi=t.match(/\bI,\s*II,\s*III,\s*IV\s+B\.Tech\s+(I{1,2})\s+Semester\b/i);
 if(multi)return [1,2,3,4].map(year=>({reg,semester:year+"-"+romanYear(multi[1]),title:t,url}));
 const m=t.match(/\b(I{1,3}|IV)\s+(?:B\.Tech|M\.Tech)\s+(I{1,2})\s+Semester\b/i)
  ||t.match(/\b(I{1,3}|IV)\s+B\.Tech\s+(I{1,2})\s*[- ]?Sem(?:ester)?\b/i)
  ||t.match(/\bB\.Tech\s+(I{1,2})\s+Year\s+(I{1,2})\s*[- ]?Sem(?:ester)?\b/i);
 let semester="All";
 if(m){
  if(/Year/i.test(m[0]))semester=romanYear(m[1])+"-"+romanYear(m[2]);
  else semester=romanYear(m[1])+"-"+romanYear(m[2]);
 }
 return {reg,semester,title:t,url};
}
function make(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function officialResultUrl(value){
 try{
  const u=new URL(value,PORTAL);
  if(u.protocol!=="https:"&&u.protocol!=="http:")return "";
  if(!["jntuacep.ac.in","www.jntuacep.ac.in"].includes(u.hostname.toLowerCase()))return "";
  if(!/^\/results\/get-results\/?$/i.test(u.pathname)||!/^r[a-z0-9_-]+$/i.test(u.searchParams.get("rid")||""))return "";
  u.protocol="https:";u.hostname="www.jntuacep.ac.in";
  if(/\/results\/?$/i.test(u.pathname))u.pathname="/results/";
  return u.href;
 }catch{return ""}
}
function stepView(){
 const regStep=$("resultsRegStep"),semStep=$("resultsSemStep"),archive=$("resultsArchiveStep");
 if(regStep)regStep.hidden=!!activeReg;
 if(semStep)semStep.hidden=!activeReg||!!activeSem;
 if(archive)archive.hidden=!activeReg||!activeSem;
}
function render(){
 const regBox=$("resultsRegulations"),semBox=$("resultsSemesters"),list=$("resultsList"),summary=$("resultsSummary");
 if(!regBox||!semBox||!list)return;
 regBox.replaceChildren();
 [...new Set(all.map(x=>x.reg))].sort((a,b)=>a==="R23"?-1:b==="R23"?1:a==="R20"?-1:b==="R20"?1:a.localeCompare(b)).forEach(reg=>{
  const b=make("button","reg-chip",reg);b.type="button";b.dataset.resultReg=reg;
  b.classList.toggle("active",reg===activeReg);b.setAttribute("aria-pressed",String(reg===activeReg));
  b.addEventListener("click",()=>{activeReg=reg;activeSem="";searchText="";if($("resultsSearch"))$("resultsSearch").value="";render()});regBox.append(b);
 });
 semBox.replaceChildren();
 SEMESTERS.forEach(s=>{const b=make("button","btn secondary result-semester",s);b.type="button";b.classList.toggle("active",s===activeSem);b.setAttribute("aria-pressed",String(s===activeSem));b.onclick=()=>{activeSem=s;searchText="";if($("resultsSearch"))$("resultsSearch").value="";stepView();render()};semBox.append(b)});
 stepView();
 if(!activeReg){list.replaceChildren();if(summary)summary.textContent="Choose a regulation to browse every matching official result notice.";return}
 if(!activeSem){list.replaceChildren();if(summary)summary.textContent="Choose a semester or All notices to see the complete official archive.";return}
 const matches=all.filter(x=>x.reg===activeReg&&x.semester===activeSem);
 const filtered=matches.filter(x=>(x.title+" "+x.reg+" "+x.semester).toLowerCase().includes(searchText));
 if(summary)summary.textContent=filtered.length+" official notice"+(filtered.length===1?"":"s")+" for "+activeReg+" · "+activeSem+". Newest official post first.";
 list.replaceChildren();
 if(!filtered.length){list.append(make("div","results-empty",matches.length?"No notices match your search. Clear the search or try another term.":"No notice was found for this selection in the official listing."));return}
 filtered.forEach((item,index)=>{
  const card=make("article","result-card"+(index===0&&!searchText?" latest":""));
  const isSupp=/supplementary|\bsupp\b/i.test(item.title),isPhase=/phase\s*\d+/i.test(item.title);
  const art=make("div","result-art "+(isSupp?"supp":isPhase?"phase":"regular")+" visual-"+(index%6+1));
  art.setAttribute("aria-hidden","true");art.append(make("span","",isSupp?"↻":isPhase?"✦":"🎓"));
  const body=make("div","result-card-body"),title=make("div","result-card-title",item.title);
  const meta=make("div","result-card-meta");meta.append(make("span","result-tag",item.reg),make("span","result-tag",item.semester==="All"?"Other semester":item.semester),make("span","result-tag",isSupp?"Supplementary":/regular/i.test(item.title)?"Regular":"Examination"));
  if(index===0&&!searchText)meta.append(make("span","result-tag","Latest official post"));
  const actions=make("div","result-card-actions"),a=make("a","result-open","Enter Hall Ticket & DOB ↗");
  a.href=officialResultUrl(item.url)||PORTAL;a.target="_blank";a.rel="noopener noreferrer";
  a.setAttribute("aria-label","Open official JNTUACEP result page for "+item.title);
  actions.append(a);body.append(title,meta,actions);card.append(art,body);list.append(card);
 });
}
function normalize(records){
 const parsed=[];
 for(const record of records||[]){
  const title=String(record.title||record.name||"").trim(),url=officialResultUrl(record.url||record.href||PORTAL);
  if(!title||!url)continue;
  const item=parseTitle(title,url);
  (Array.isArray(item)?item:[item]).forEach(x=>parsed.push({...x,url,sourceOrder:Number(record.order??parsed.length)}));
 }
 const unique=new Map();parsed.forEach(x=>{const key=x.title+"|"+x.url;if(!unique.has(key))unique.set(key,x)});
 return [...unique.values()].sort((a,b)=>a.sourceOrder-b.sourceOrder);
}
async function readArchiveDatabase(){
 const client=window.supabaseClient;
 if(!client)return [];
 const {data,error}=await client.from("official_result_notices")
  .select("title,regulation_code,semester_code,result_url,source_order,last_seen_at")
  .order("source_order",{ascending:true});
 if(error)throw error;
 return (data||[]).map(row=>({title:row.title,reg:row.regulation_code,semester:row.semester_code,url:row.result_url,sourceOrder:row.source_order}));
}
async function saveArchiveDatabase(records){
 const client=window.supabaseClient;
 if(!client||!records.length)return;
 const existing=await readArchiveDatabase();
 const keys=new Set(existing.map(x=>x.url+"|"+x.semester));
 const fresh=records.filter(x=>!keys.has(x.url+"|"+x.semester)).map(x=>({
  title:x.title,regulation_code:x.reg,semester_code:x.semester,result_url:x.url,
  source_order:Number(x.sourceOrder)||0,source:"JNTUA College of Engineering official results portal"
 }));
 if(!fresh.length)return;
 const {error}=await client.from("official_result_notices").insert(fresh);
 if(error&&error.code!=="23505")throw error;
}
async function load(){
 const status=$("resultsStatus");if(!status)return;
 status.textContent="Loading official JNTUA result notices…";
 let snapshot=[],live=[],liveUpdated=false,liveError="",dbError="";
 try{
  const response=await fetch("./results-data.json",{cache:"no-store"});
  if(response.ok){const data=await response.json();if(Array.isArray(data.notices))snapshot=normalize(data.notices)}
 }catch(error){liveError=error.message}
 try{
  const response=await fetch(PROXY,{headers:{Accept:"text/plain"},cache:"no-store"});
  if(!response.ok)throw new Error("Official listing mirror returned HTTP "+response.status);
  const source=await response.text(),links=[],re=/\[([^\]]{8,300})\]\(([^\s)]+)\)/g;let match;
  while((match=re.exec(source))){
   let href;try{href=new URL(match[2],PORTAL).href}catch{continue}
   const item=parseTitle(match[1],href);
   (Array.isArray(item)?item:[item]).forEach(x=>links.push({...x,url:href,sourceOrder:links.length}));
  }
  live=normalize(links);liveUpdated=live.length>0;
 }catch(error){liveError=error.message}
 try{
  let stored=await readArchiveDatabase();
  if(!stored.length){
   const seed=snapshot.length?snapshot:live;
   if(seed.length){await saveArchiveDatabase(seed);stored=await readArchiveDatabase()}
  }else if(live.length){
   await saveArchiveDatabase(live);
   stored=await readArchiveDatabase();
  }
  all=stored.length?stored:(snapshot.length?snapshot:live);
 }catch(error){
  dbError=error.message;
  all=snapshot.length?snapshot:live;
 }
 status.textContent=all.length
  ?"Loaded "+all.length+" official result links from the saved archive. "+(dbError?"Cloud archive sync unavailable; showing the verified source snapshot.": "Archive database connected.")+(liveUpdated?" Official listing refreshed.":"")
  :"No individual official result links could be loaded. "+(liveError||dbError||"The archive is temporarily unavailable.")+" Please retry later.";
 render();
}
$("resultsBackReg")?.addEventListener("click",()=>{activeReg="";activeSem="";searchText="";render()});
$("resultsBackSem")?.addEventListener("click",()=>{activeSem="";searchText="";if($("resultsSearch"))$("resultsSearch").value="";render()});
$("resultsSearch")?.addEventListener("input",e=>{searchText=e.target.value.trim().toLowerCase();render()});
window.addEventListener("load",load,{once:true});
window.addEventListener("supabase-ready",()=>{if(!document.hidden)load()});
setInterval(()=>{if(!document.hidden)load()},60000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)load()});
})();