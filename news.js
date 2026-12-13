/* Live official JNTUA CEP latest-news reader for the Overview dashboard. */
(()=>{"use strict";
 const root=document.getElementById("homeNews");if(!root)return;
 const SOURCE="https://www.jntuacep.ac.in/more/latest-news.php";
 const PROXY="https://r.jina.ai/http://www.jntuacep.ac.in/more/latest-news.php";
 const CACHE_KEY="jsh_official_news_v1",TTL=30*60*1000;
 const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
 function render(items,label){
  root.replaceChildren();
  if(!items.length){const empty=document.createElement("div");empty.className="home-news-empty";empty.textContent="The latest-news list is temporarily unavailable. Open the official notice board for current updates.";root.append(empty);return;}
  items.slice(0,6).forEach(item=>{const a=document.createElement("a");a.className="home-news-item";a.href=item.url||SOURCE;a.target="_blank";a.rel="noopener noreferrer";const left=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small");title.textContent=item.title;meta.textContent=label||"Official JNTUA CEP announcement";left.append(title,meta);const arrow=document.createElement("span");arrow.className="news-arrow";arrow.textContent="↗";a.append(left,arrow);root.append(a);});
 }
 function parse(markdown){
  const out=[],seen=new Set(),re=/\[([^\]]{8,300})\]\((https?:\/\/[^\s)]+)\)/g;let m;
  while((m=re.exec(markdown))){const title=m[1].replace(/\s+/g," ").trim(),url=m[2];if(!/jntuacep\.ac\.in/i.test(url)||/latest-news\.php|notice-board\.php/i.test(url))continue;const key=title.toLowerCase();if(seen.has(key))continue;seen.add(key);out.push({title,url});}
  if(!out.length){markdown.split("\n").map(x=>x.trim()).filter(x=>x.length>12&&x.length<260&&!/^#|^\[|^\||^[-*]/.test(x)).slice(0,8).forEach(title=>out.push({title,url:SOURCE}));}
  return out;
 }
 async function load(){
  try{
   const saved=JSON.parse(sessionStorage.getItem(CACHE_KEY)||"null");
   if(saved?.time&&Date.now()-saved.time<TTL&&Array.isArray(saved.items)){render(saved.items,"Official JNTUA CEP · recently refreshed");return;}
  }catch{}
  try{
   const response=await fetch(PROXY,{headers:{Accept:"text/plain"},cache:"no-store",signal:AbortSignal.timeout(12000)});
   if(!response.ok)throw new Error("HTTP "+response.status);
   const items=parse(await response.text());
   if(!items.length)throw new Error("No notice links found");
   sessionStorage.setItem(CACHE_KEY,JSON.stringify({time:Date.now(),items}));
   render(items,"Official JNTUA CEP · latest published update");
  }catch(error){
   try{const saved=JSON.parse(sessionStorage.getItem(CACHE_KEY)||"null");if(saved?.items?.length){render(saved.items,"Official JNTUA CEP · cached updates");return;}}catch{}
   render([],"");
  }
 }
 load();
})();