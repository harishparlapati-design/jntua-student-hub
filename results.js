/* JNTUA Student Hub — official results index reader.
   Reads the published result-link directory; never asks for hall-ticket credentials. */
(()=>{"use strict";
const $=id=>document.getElementById(id);
const PORTAL="https://jntuacep.ac.in/results/";
const PROXY="https://r.jina.ai/http://jntuacep.ac.in/results/";
const semesters=["1-1","1-2","2-1","2-2","3-1","3-2","4-1","4-2"];
let all=[],activeReg="",activeSem="";
function romanYear(n){return ({I:1,II:2,III:3,IV:4})[String(n||"").toUpperCase()]||0}
function parseTitle(title,url){
 const t=title.replace(/\s+/g," ").trim();
 let reg=(t.match(/\b(R20|R23)\b/i)||[])[1]?.toUpperCase();
 if(!reg)return null;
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
function render(){
 const regBox=$("resultsRegulations"),semBox=$("resultsSemesters"),list=$("resultsList");
 if(!regBox||!semBox||!list)return;
 regBox.querySelectorAll("[data-result-reg]").forEach(b=>b.classList.toggle("active",b.dataset.resultReg===activeReg));
 semBox.hidden=!activeReg;semBox.replaceChildren();
 semesters.forEach(s=>{const b=document.createElement("button");b.className="btn secondary result-semester";b.textContent=s;b.classList.toggle("active",s===activeSem);b.onclick=()=>{activeSem=s;render()};semBox.append(b)});
 if(!activeReg){list.innerHTML='<div class="result-empty">Select R20 or R23 to view available semester results.</div>';return}
 if(!activeSem){list.innerHTML='<div class="result-empty">Select a semester. Only semesters with published links will show results.</div>';return}
 const matches=all.filter(x=>x.reg===activeReg&&x.semester===activeSem);
 // Keep the order published by JNTUACEP (the portal lists newest results first).
 if(!matches.length){list.innerHTML='<div class="result-empty">No '+activeReg+' result link for '+activeSem+' was found in the official listing. Check the official portal for updates.</div>';return}
 list.replaceChildren();
 matches.forEach(item=>{const row=document.createElement("div");row.className="result-link";const left=document.createElement("div");const title=document.createElement("div");title.textContent=item.title;const meta=document.createElement("div");meta.className="result-meta";meta.textContent="Official JNTUACEP result application";left.append(title,meta);const a=document.createElement("a");a.href=item.url;a.target="_blank";a.rel="noopener noreferrer";a.textContent="Open result ↗";row.append(left,a);list.append(row)});
}
async function load(){
 const status=$("resultsStatus");if(!status)return;
 status.textContent="Fetching the official JNTUACEP results listing…";
 try{
  const response=await fetch(PROXY,{headers:{Accept:"text/plain"},cache:"no-store"});
  if(!response.ok)throw new Error("The public listing mirror returned HTTP "+response.status);
  const text=await response.text();const links=[];
  // Jina Reader returns Markdown links. Keep the official destination URL from each anchor.
  const re=/\[([^\]]{8,300})\]\(([^\s)]+)\)/g;let m;
  while((m=re.exec(text))){const href=m[2].startsWith("http")?m[2]:new URL(m[2],PORTAL).href;const item=parseTitle(m[1],href);if(Array.isArray(item))links.push(...item);else if(item)links.push(item)}
  // Also support HTML-like anchors if the reader changes its output format.
  if(!links.length){const doc=new DOMParser().parseFromString(text,"text/html");doc.querySelectorAll("a[href]").forEach(a=>{const item=parseTitle(a.textContent,a.href);if(Array.isArray(item))links.push(...item);else if(item)links.push(item)})}
  const unique=new Map();links.forEach(x=>unique.set(x.reg+"|"+x.semester+"|"+x.url,x));all=[...unique.values()];
  status.textContent=all.length?"Loaded "+all.length+" R20/R23 B.Tech result links from the official listing.":"The listing was reached, but its result links could not be parsed. Use the official portal link below.";
  render();
 }catch(error){
  status.textContent="Automatic listing is temporarily unavailable ("+error.message+"). The official portal remains available below; this page will retry when refreshed.";
  render();
 }
}
document.querySelectorAll("[data-result-reg]").forEach(b=>b.addEventListener("click",()=>{activeReg=b.dataset.resultReg;activeSem="";render()}));
window.addEventListener("load",load,{once:true});
})();
