/* JNTUA Student Hub — complete official result archive.
   The scheduled repository snapshot is preferred; the official listing mirror is fallback. */
(()=>{"use strict";
const $=id=>document.getElementById(id);
const PORTAL="https://www.jntuacep.ac.in/results/";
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
 SEMESTERS.filter(s=>all.some(item=>item.reg===activeReg&&item.semester===s)).forEach(s=>{const b=make("button","btn secondary result-semester",s);b.type="button";b.classList.toggle("active",s===activeSem);b.setAttribute("aria-pressed",String(s===activeSem));b.onclick=()=>{activeSem=s;searchText="";if($("resultsSearch"))$("resultsSearch").value="";stepView();render()};semBox.append(b)});
 stepView();
 if(!activeReg){list.replaceChildren();if(summary)summary.textContent="Choose a regulation to browse every matching official result notice.";return}
 if(!activeSem){list.replaceChildren();if(summary)summary.textContent="Choose one of the semesters that has published result links.";return}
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
async function waitForSupabaseClient(timeout=10000){
 if(window.supabaseClient)return window.supabaseClient;
 return await new Promise(resolve=>{
  let done=false;
  const finish=value=>{if(done)return;done=true;clearTimeout(timer);window.removeEventListener("supabase-ready",ready);resolve(value)};
  const ready=()=>finish(window.supabaseClient||null);
  const timer=setTimeout(()=>finish(window.supabaseClient||null),timeout);
  window.addEventListener("supabase-ready",ready,{once:true});
 });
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
let loadInProgress=false;
async function load(){
 if(loadInProgress)return;
 loadInProgress=true;
 const status=$("resultsStatus");if(!status)return;
 status.textContent="Connecting to the official JNTUA results archive…";
 let snapshot=[],syncMessage="",dbError="";
 try{
  const response=await fetch("./results-data.json",{cache:"no-store"});
  if(response.ok){const data=await response.json();if(Array.isArray(data.notices))snapshot=normalize(data.notices)}
 }catch(error){dbError=error.message}
 const client=await waitForSupabaseClient();
 if(client){
  try{
   const {data,error}=await client.functions.invoke("sync-official-results",{method:"GET"});
   if(error)throw error;
   if(data?.ok)syncMessage=data.cached?"Official archive is up to date.":"Official JNTUA listing refreshed.";
   else if(data?.error)throw new Error(data.error);
  }catch(error){dbError=error.message||"Official source refresh is temporarily unavailable."}
  try{all=await readArchiveDatabase()}catch(error){dbError=error.message}
 }
 if(!all.length)all=snapshot;
 status.textContent=all.length
  ?"Loaded "+all.length+" direct result links, organized by regulation and semester. "+(syncMessage||"Showing the last saved archive.")+(dbError?" Source refresh note: "+dbError:"")
  :"No saved direct result links are available yet. "+(dbError||"The official results source could not be reached. Please retry later.");
 render();
 loadInProgress=false;
}
$("resultsBackReg")?.addEventListener("click",()=>{activeReg="";activeSem="";searchText="";render()});
$("resultsBackSem")?.addEventListener("click",()=>{activeSem="";searchText="";if($("resultsSearch"))$("resultsSearch").value="";render()});
$("resultsSearch")?.addEventListener("input",e=>{searchText=e.target.value.trim().toLowerCase();render()});
window.addEventListener("load",load,{once:true});
window.addEventListener("supabase-ready",()=>{
 if(!document.hidden)load();
 const client=window.supabaseClient;
 if(client&&!window.__officialResultsRealtime){
  window.__officialResultsRealtime=client.channel("official-results-live")
   .on("postgres_changes",{event:"*",schema:"public",table:"official_result_notices"},()=>{if(!document.hidden)load()})
   .subscribe();
 }
});
setInterval(()=>{if(!document.hidden)load()},60*1000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)load()});
})();