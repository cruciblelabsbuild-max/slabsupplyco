import {analyticsExclusionCookie,adsOptOutCookie,cookiePresent,metaPageAllowed,metaEventNames,type MetaEvent} from './core';
type Pixel=((...args:unknown[])=>void)&{callMethod?:(...args:unknown[])=>void;queue:unknown[][];loaded:boolean;version:string;push:Pixel;disablePushState?:boolean};
declare global {interface Window {fbq?:Pixel;_fbq?:Pixel;}}
let configured=false,pixelId='',denied=false;
const pending:MetaEvent[]=[];
const sent=new Set<string>();
export function browserTrackingBlocked(){return typeof window==='undefined'||navigator.doNotTrack==='1'||(navigator as Navigator&{globalPrivacyControl?:boolean}).globalPrivacyControl===true||cookiePresent(document.cookie,analyticsExclusionCookie)||cookiePresent(document.cookie,adsOptOutCookie);}
export function setTrackingPreferences(){
 const url=new URL(window.location.href);
 const write=(name:string,on:boolean)=>{document.cookie=`${name}=${on?'1':''}; Path=/; Max-Age=${on?31536000:0}; SameSite=Lax; Secure`;};
 if(url.searchParams.get('ssc_qa')==='1')write(analyticsExclusionCookie,true);
 if(url.searchParams.get('ssc_qa')==='0'){const excluded=cookiePresent(document.cookie,analyticsExclusionCookie);write(analyticsExclusionCookie,false);if(excluded){try{sessionStorage.removeItem('ssc_visit_context');sessionStorage.removeItem('ssc_visit_v1');}catch{}}}
 if(url.searchParams.get('ads')==='off')write(adsOptOutCookie,true);
 if(url.searchParams.get('ads')==='on')write(adsOptOutCookie,false);
}
export function excludeBrowser(){document.cookie=`${analyticsExclusionCookie}=1; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;disableMeta();}
export function safePixelContext(){
 if(!metaPageAllowed(window.location.href))return false;
 try{const ref=new URL(document.referrer);if(ref.origin===window.location.origin&&!metaPageAllowed(ref.href))return false;}catch{}
 return true;
}
export function pauseMeta(){window.fbq?.('consent','revoke');}
export function disableMeta(){denied=true;pending.length=0;window.fbq?.('consent','revoke');}
export function enableMeta(id:string){
 if(denied||browserTrackingBlocked()||!safePixelContext()||!/^\d{8,25}$/.test(id))return;
 if(configured){window.fbq?.('consent','grant');return;}
 pixelId=id;
 if(!window.fbq){
  const f=((...args:unknown[])=>{if(f.callMethod)f.callMethod(...args);else f.queue.push(args);}) as Pixel;
  f.disablePushState=true;f.queue=[];f.loaded=true;f.version='2.0';f.push=f;window.fbq=f;window._fbq=f;
  const script=document.createElement('script');script.async=true;script.src='https://connect.facebook.net/en_US/fbevents.js';script.id='ssc-meta-pixel';document.head.appendChild(script);
 }
 window.fbq.disablePushState=true;
 // Route changes are counted explicitly after public-path and QA checks.
 // No automatic form-field capture, advanced matching, or inferred events.
 window.fbq('consent','grant');window.fbq('set','autoConfig',false,id);window.fbq('init',id);configured=true;
 for(const event of pending.splice(0))send(event);
}
function send(event:MetaEvent){
 if(denied||browserTrackingBlocked()||document.visibilityState!=='visible')return;
 if(!safePixelContext())return;
 if(event.id&&sent.has(event.id))return;
 if(event.id)sent.add(event.id);
 window.fbq?.('trackSingle',pixelId,event.name,event.data,...(event.id?[{eventID:event.id}]:[]));
}
export function trackMeta(name:string,data:Record<string,unknown>={},id?:string){
 if(typeof window==='undefined'||denied||browserTrackingBlocked()||!metaEventNames.has(name)||!metaPageAllowed(window.location.href))return;
 const event={name,data,id};if(configured)send(event);else if(pending.length<25)pending.push(event);
}
export function metaReady(){return configured&&!denied&&!browserTrackingBlocked();}
