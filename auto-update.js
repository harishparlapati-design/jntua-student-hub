/* JNTUA Student Hub — picks up new commits while the site or app is open. */
(()=>{"use strict";
 if(!/^https?:$/.test(location.protocol))return;
 const PAGE_FILES=["./index.html","./motion-effects.js","./auto-update.js","./academic-catalogue.js","./student-sync.js","./results.js","./news.js","./papers.js","./regulation-wizard-v4.js","./sgpa-enhancements.js","./supabase-config.js"];
 const seen={};
 let typed=false,pageChanged=false,busy=false;
 document.addEventListener("input",()=>{typed=true},{capture:true,passive:true});

 /* A HEAD request reads only the file's version tag, not the whole file. */
 async function changed(url){
  const response=await fetch(url,{method:"HEAD",cache:"no-store"});
  const tag=response.ok&&(response.headers.get("etag")||response.headers.get("last-modified"));
  if(!tag)return false;
  const different=url in seen&&seen[url]!==tag;
  seen[url]=tag;
  return different;
 }

 async function check(){
  if(busy||document.hidden||!navigator.onLine)return;
  busy=true;
  try{
   for(const url of PAGE_FILES)if(await changed(url))pageChanged=true;
   /* Never reload over something the student has typed. */
   if(pageChanged&&!typed)location.reload();
  }catch(error){/* offline or server busy: try again later */}
  finally{busy=false}
 }

 check();
 setInterval(check,60000);
 document.addEventListener("visibilitychange",check);
 window.addEventListener("online",check);
})();
