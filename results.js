/* JNTUA Student Hub — searchable official JNTUACEP results archive. */
(()=>{"use strict";
const $=id=>document.getElementById(id);
const PORTAL="https://jntuacep.ac.in/results/";
const PROXY="https://r.jina.ai/http://jntuacep.ac.in/results/";
const semesters=["1-1","1-2","2-1","2-2","3-1","3-2","4-1","4-2"];
let all=[],activeReg="",activeSem="",searchText="";
const romanYear=n=>({I:1,II:2,III:3,IV:4})[String(n||"").toUpperCase()]||0;
function parseTitle(title,url){
 const t=String(title||"").replace(/\s+/g," ").trim();
 const reg=(t.match(/\b(R20|R23)\b/i)||[])[1]?.toUpperCase();if(!reg)return null;
 let m=t.match(/\bI,\s*II,\s*III,\s*IV\s+B\.Tech\s+(I{1,2})\s+Semester\b/i);
 if(m){const sem=romanYear(m[1]);return [1,2,3,4].map(year=>({reg,semester:year+"-"+sem,title:t,url}));}
 let year=0,sem=0;
 m=t.match(/\b(I{1,3}|IV)\s+B\.Tech\s+(I{1,2})\s+Semester\b/i);
 if(m){year=romanYear(m[1]);sem=romanYear(m[2]);}
 if(!year){m=t.match(/\bB\.Tech\s+(I{1,2})\s+Year\s+(I{1,2})\s*[- ]?Sem\b/i);if(m){year=romanYear(m[1]);sem=romanYear(m[2]);}}
 if(!year){m=t.match(/\b(I{1,3}|IV)\s+B\.Tech\s+(I{1,2})\s*[- ]?Sem\b/i);if(m){year=romanYear(m[1]);sem=romanYear(m[2]);}}
 if(!year||!sem)return null;
 return {reg,semester:year+"-"+sem,title:t,url};
}
function make(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function render(){
 const regBox=$("resultsRegulations"),semBox=$("resultsSemesters"),list=$("resultsList"),summary=$("resultsSummary");
 if(!regBox||!semBox||!list)return;
 regBox.querySelectorAll("[data-result-reg]").forEach(b=>{const on=b.dataset.resultReg===activeReg;b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on))});
 semBox.replaceChildren();
 if(!activeReg){semBox.append(make("span","results-prompt","Choose a regulation first"));list.replaceChildren(make("div","results-empty","Select R20 or R23 to view published B.Tech results."));if(summary)summary.textContent="Select a regulation and semester to browse results.";return}
 semesters.forEach(s=>{const b=make("button","btn secondary result-semester",s);b.type="button";b.classList.toggle("active",s===activeSem);b.setAttribute("aria-pressed",String(s===activeSem));b.onclick=()=>{activeSem=s;render()};semBox.append(b)});
 if(!activeSem){list.replaceChildren(make("div","results-empty","Select a semester. The newest announcement and its previous result phases will appear here."));if(summary)summary.textContent="Choose a semester to see the latest result and archive.";return}
 const matches=all.filter(x=>x.reg===activeReg&&x.semester===activeSem);
 const filtered=matches.filter(x=>(x.title+" "+x.reg+" "+x.semester).toLowerCase().includes(searchText));
 if(summary)summary.innerHTML="";
 if(summary){const count=make("span","results-count",String(filtered.length));summary.append(count,document.createTextNode(" result announcement"+(filtered.length===1?"":"s")+" found for "+activeReg+" · "+activeSem+(searchText?" matching your search":"")+". Newest official listing appears first."))}
 list.replaceChildren();
 if(!filtered.length){list.append(make("div","results-empty",matches.length?"No announcements match your search. Try another word or clear the search.":"No "+activeReg+" B.Tech "+activeSem+" link was found in the current official listing."));return}
 filtered.forEach((item,index)=>{
  const card=make("article","result-card"+(index===0&&!searchText?" latest":""));
  const isSupp=/supplementary/i.test(item.title),isPhase=/phase\s*\d+/i.test(item.title);
  const art=make("div","result-art "+(isSupp?"supp":isPhase?"phase":"regular"));
  art.setAttribute("aria-hidden","true");art.append(make("span","",isSupp?"🔄":isPhase?"🏅":"🎓"));
  const body=make("div","result-card-body"),title=make("div","result-card-title",item.title);
  const meta=make("div","result-card-meta");meta.append(make("span","result-tag",item.reg),make("span","result-tag",item.semester),make("span","result-tag",isSupp?"Supplementary":/regular/i.test(item.title)?"Regular":"Examination"));
  if(index===0&&!searchText)meta.append(make("span","result-tag","Latest listed"));
  const actions=make("div","result-card-actions"),a=make("a","result-open","View on JNTUACEP ↗");
  a.href=item.url;a.target="_blank";a.rel="noopener noreferrer";a.setAttribute("aria-label","Open "+item.title+" on the official JNTUACEP website");
  actions.append(a);body.append(title,meta,actions);card.append(art,body);list.append(card);
 });
}
async function load(){
 const status=$("resultsStatus");if(!status)return;
 status.textContent="Fetching the official JNTUACEP results listing…";
 try{
  const response=await fetch(PROXY,{headers:{Accept:"text/plain"},cache:"no-store"});if(!response.ok)throw new Error("Official listing mirror returned HTTP "+response.status);
  const text=await response.text(),links=[];const re=/\[([^\]]{8,300})\]\(([^\s)]+)\)/g;let m;
  while((m=re.exec(text))){const href=m[2].startsWith("http")?m[2]:new URL(m[2],PORTAL).href;const parsed=parseTitle(m[1],href);if(Array.isArray(parsed))links.push(...parsed);else if(parsed)links.push(parsed)}
  if(!links.length){const doc=new DOMParser().parseFromString(text,"text/html");doc.querySelectorAll("a[href]").forEach(a=>{const parsed=parseTitle(a.textContent,a.href);if(Array.isArray(parsed))links.push(...parsed);else if(parsed)links.push(parsed)})}
  const unique=new Map();links.forEach(x=>unique.set(x.reg+"|"+x.semester+"|"+x.url,x));all=[...unique.values()];
  status.textContent=all.length?"Loaded "+all.length+" R20/R23 B.Tech result entries from the official JNTUACEP listing. The first matching entry is the latest published listing.":"The official listing opened, but its links could not be read. Use the official portal link below.";
  render();
 }catch(error){status.textContent="Automatic results refresh is temporarily unavailable ("+error.message+"). Previously cached links are not shown as current; open the official portal below or refresh later.";render()}
}
document.querySelectorAll("[data-result-reg]").forEach(b=>b.addEventListener("click",()=>{activeReg=b.dataset.resultReg;activeSem="";render()}));
$("resultsSearch")?.addEventListener("input",e=>{searchText=e.target.value.trim().toLowerCase();render()});
window.addEventListener("load",load,{once:true});
})();