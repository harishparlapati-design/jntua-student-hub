/* JNTUA Student Hub — gentle device-motion and pointer parallax. */
(()=>{"use strict";
 const root=document.documentElement,body=document.body;
 if(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)return;
 let permissionAsked=false;
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 function apply(x,y){
  root.style.setProperty("--motion-x",clamp(x,-1,1).toFixed(3));
  root.style.setProperty("--motion-y",clamp(y,-1,1).toFixed(3));
  body.classList.add("motion-active");
 }
 function orientation(e){
  if(!Number.isFinite(e.gamma)||!Number.isFinite(e.beta))return;
  apply(e.gamma/32,(e.beta-35)/48);
 }
 function enable(){
  if(permissionAsked)return;permissionAsked=true;
  const D=window.DeviceOrientationEvent;
  if(D&&typeof D.requestPermission==="function"){
   D.requestPermission().then(result=>{if(result==="granted")window.addEventListener("deviceorientation",orientation,{passive:true})}).catch(()=>{});
  }
 }
 document.addEventListener("pointerdown",enable,{once:true,passive:true});
 window.addEventListener("deviceorientation",e=>{if(permissionAsked)orientation(e)},{passive:true});
 window.addEventListener("pointermove",e=>{
  if(e.pointerType!=="mouse"&&window.DeviceOrientationEvent)return;
  apply((e.clientX/Math.max(1,innerWidth)-.5)*.84,(e.clientY/Math.max(1,innerHeight)-.5)*.84);
 },{passive:true});
 document.addEventListener("visibilitychange",()=>{if(document.hidden)apply(0,0)});
 window.addEventListener("orientationchange",()=>apply(0,0),{passive:true});
 apply(0,0);
})();