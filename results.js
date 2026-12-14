/* JNTUA Student Hub — guided R20/R23 result archive.
   Order follows the official JNTUACEP results page (newest post first). */
(()=>{"use strict";
const $=id=>document.getElementById(id);
const PORTAL="https://www.jntuacep.ac.in/results/";
const PROXY="https://r.jina.ai/http://www.jntuacep.ac.in/results/";
const semesters=["1-1","1-2","2-1","2-2","3-1","3-2","4-1","4-2"];
let all=[],activeReg="",activeSem="",searchText="";
const romanYear=n=>({I:1,II:2,III:3,IV:4})[String(n||"").toUpperCase()]||0;
function parseTitle(title,url){
 const t=String(title||"").replace(/\s+/g," ").trim();
 const reg=(t.match(/\b(R20|R23)\b/i)||[])[1]?.toUpperCase();if(!reg)return null;
 let m=t.match(/\bI,\s*II,\s*III,\s*IV\s+B\.Tech\s+(I{1,2})\s+Semester\b/i);
 if(m)return [1,2,3,4].map(year=>({reg,semester:year+"-"+romanYear(m[1]),title:t,url}));
 let year=0,sem=0;
 m=t.match(/\b(I{1,3}|IV)\s+B\.Tech\s+(I{1,2})\s+Semester\b/i);
 if(m){year=romanYear(m[1]);sem=romanYear(m[2]);}
 if(!year){m=t.match(/\bB\.Tech\s+(I{1,2})\s+Year\s+(I{1,2})\s*[- ]?Sem(?:ester)?\b/i);if(m){year=romanYear(m[1]);sem=romanYear(m[2]);}}
 if(!year){m=t.match(/\b(I{1,3}|IV)\s+B\.Tech\s+(I{1,2})\s*[- ]?Sem(?:ester)?\b/i);if(m){year=romanYear(m[1]);sem=romanYear(m[2]);}}
 if(!year||!sem)return null;
 return {reg,semester:year+"-"+sem,title:t,url};
}
function make(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function officialResultUrl(value){
 try{
  const u=new URL(value,PORTAL);
  if(!/^https?:$/.test(u.protocol))return "";
  if(!["jntuacep.ac.in","www.jntuacep.ac.in"].includes(u.hostname.toLowerCase()))return "";
  if(!/\/results\/get-results\/?$/i.test(u.pathname))return "";
  u.protocol="https:";u.hostname="www.jntuacep.ac.in";u.pathname="/results/get-results/";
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
 regBox.querySelectorAll("[data-result-reg]").forEach(b=>{const on=b.dataset.resultReg===activeReg;b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on))});
 semBox.replaceChildren();
 semesters.forEach(s=>{const b=make("button","btn secondary result-semester",s);b.type="button";b.classList.toggle("active",s===activeSem);b.setAttribute("aria-pressed",String(s===activeSem));b.onclick=()=>{activeSem=s;searchText="";if($("resultsSearch"))$("resultsSearch").value="";stepView();render()};semBox.append(b)});
 stepView();
 if(!activeReg){list.replaceChildren();if(summary)summary.textContent="Choose R20 or R23 to continue.";return}
 if(!activeSem){list.replaceChildren();if(summary)summary.textContent="Choose a semester to see the latest result notice and its complete previous-result archive.";return}
 const matches=all.filter(x=>x.reg===activeReg&&x.semester===activeSem);
 const filtered=matches.filter(x=>(x.title+" "+x.reg+" "+x.semester).toLowerCase().includes(searchText));
 if(summary)summary.textContent=filtered.length+" official result notice"+(filtered.length===1?"":"s")+" for "+activeReg+" · "+activeSem+". Newest official post first.";
 list.replaceChildren();
 if(!filtered.length){list.append(make("div","results-empty",matches.length?"No notices match your search. Clear the search or try another term.":"No "+activeReg+" B.Tech "+activeSem+" link was found in the current official listing."));return}
 filtered.forEach((item,index)=>{
  const card=make("article","result-card"+(index===0&&!searchText?" latest":""));
  const isSupp=/supplementary|\bsupp\b/i.test(item.title),isPhase=/phase\s*\d+/i.test(item.title);
  const art=make("div","result-art "+(isSupp?"supp":isPhase?"phase":"regular")+" visual-"+(index%6+1));
  art.setAttribute("aria-hidden","true");art.append(make("span","",isSupp?"↻":isPhase?"✦":"🎓"));
  const body=make("div","result-card-body"),title=make("div","result-card-title",item.title);
  const meta=make("div","result-card-meta");meta.append(make("span","result-tag",item.reg),make("span","result-tag",item.semester),make("span","result-tag",isSupp?"Supplementary":/regular/i.test(item.title)?"Regular":"Examination"));
  if(index===0&&!searchText)meta.append(make("span","result-tag","Latest official post"));
  const actions=make("div","result-card-actions"),a=make("a","result-open","Result ↗");
  a.href=officialResultUrl(item.url)||PORTAL;a.target="_blank";a.rel="noopener noreferrer";
  a.setAttribute("aria-label","Open official result page for "+item.title);
  actions.append(a);body.append(title,meta,actions);card.append(art,body);list.append(card);
 });
}
async function load(){
 const status=$("resultsStatus");if(!status)return;
 status.textContent="Fetching the official JNTUACEP results listing…";
 try{
  const response=await fetch(PROXY,{headers:{Accept:"text/plain"},cache:"no-store"});if(!response.ok)throw new Error("Official listing mirror returned HTTP "+response.status);
  const source=await response.text(),links=[];const re=/\[([^\]]{8,300})\]\(([^\s)]+)\)/g;let m;
  while((m=re.exec(source))){
   let href;try{href=new URL(m[2],PORTAL).href}catch{continue}
   const parsed=parseTitle(m[1],href);if(Array.isArray(parsed))links.push(...parsed);else if(parsed)links.push(parsed);
  }
  if(!links.length){const doc=new DOMParser().parseFromString(source,"text/html");doc.querySelectorAll("a[href]").forEach(a=>{const href=officialResultUrl(a.href);if(!href)return;const parsed=parseTitle(a.textContent,href);if(Array.isArray(parsed))links.push(...parsed);else if(parsed)links.push(parsed)})}
  const unique=new Map();links.forEach((x,i)=>{const key=x.reg+"|"+x.semester+"|"+x.url;if(!unique.has(key))unique.set(key,{...x,sourceOrder:i})});
  // Keep official page order: it is the source's newest-to-oldest publication order.
  all=[...unique.values()].sort((a,b)=>a.sourceOrder-b.sourceOrder);
  status.textContent=all.length?"Loaded "+all.length+" R20/R23 B.Tech result links from the official JNTUACEP listing. Select a regulation and semester to browse every available post.":"The official listing opened, but no matching R20/R23 B.Tech links could be read. Use the official portal link below.";
  render();
 }catch(error){status.textContent="Automatic archive refresh is temporarily unavailable ("+error.message+"). Open the official JNTUACEP results portal below and try again later.";render()}
}
document.querySelectorAll("[data-result-reg]").forEach(b=>b.addEventListener("click",()=>{activeReg=b.dataset.resultReg;activeSem="";searchText="";if($("resultsSearch"))$("resultsSearch").value="";render()}));
$("resultsBackReg")?.addEventListener("click",()=>{activeReg="";activeSem="";searchText="";render()});
$("resultsBackSem")?.addEventListener("click",()=>{activeSem="";searchText="";if($("resultsSearch"))$("resultsSearch").value="";render()});
$("resultsSearch")?.addEventListener("input",e=>{searchText=e.target.value.trim().toLowerCase();render()});
window.addEventListener("load",load,{once:true});
})();