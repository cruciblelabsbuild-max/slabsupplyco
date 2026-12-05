import {browserTrackingBlocked,setTrackingPreferences,trackMeta} from './meta/client';
import {landingAttribution,visitCookie,visitUuid,type Attribution} from './attribution';
let memorySession='',memoryQaRun='',lastActive=0,attribution:Attribution|undefined;
function qaRun(){return document.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith('ssc_measurement_test='))?.slice('ssc_measurement_test='.length)||'';}
function usageBlocked(){return navigator.doNotTrack==='1'||(navigator as Navigator&{globalPrivacyControl?:boolean}).globalPrivacyControl===true||browserTrackingBlocked()&&!visitUuid.test(qaRun());}
export function usageSession(){
 setTrackingPreferences();
 if(usageBlocked())return null;
 const now=Date.now();if(memoryQaRun!==qaRun()){memorySession='';attribution=undefined;lastActive=0;memoryQaRun=qaRun();}
 try{const cookie=document.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith('ssc_visit_context_v2='))?.slice('ssc_visit_context_v2='.length);const saved=JSON.parse(sessionStorage.getItem('ssc_visit_context')||(cookie?decodeURIComponent(cookie):'null'));if(saved&&String(saved.qaRun||'')===qaRun()&&visitUuid.test(saved.id)&&Number.isFinite(saved.at)&&now-saved.at<1800000){memorySession=saved.id;lastActive=saved.at;attribution=saved.attribution;}}catch{}
 if(!memorySession||now-lastActive>=1800000){memorySession=crypto.randomUUID();attribution=landingAttribution(window.location.href,document.referrer,/Mobi|Android|iPhone/.test(navigator.userAgent)?'mobile':/iPad|Tablet/.test(navigator.userAgent)?'tablet':'desktop');}
 lastActive=now;
 const context=JSON.stringify({id:memorySession,at:now,attribution,qaRun:qaRun()});
 document.cookie=`ssc_visit_context_v2=${encodeURIComponent(context)}; Path=/; Max-Age=1800; SameSite=Lax; Secure`;
 try{sessionStorage.setItem('ssc_visit_context',context);sessionStorage.setItem(visitCookie,memorySession);}catch{}
 document.cookie=`${visitCookie}=${memorySession}; Path=/; Max-Age=1800; SameSite=Lax; Secure`;
 return {session:memorySession,attribution};
}
export function recordUsage(event:'page_view'|'bag_add'|'signup_start'|'auth_complete'|'auth_required'|'heartbeat'|'membership_details_view'|'membership_summary_view'|'membership_cta_click',slug?:string,intent?:'membership'|'cards'|'browse'){
 if(typeof window==='undefined'||document.visibilityState!=='visible'||window.location.pathname.startsWith('/trade-admin'))return;
 try{
  const visit=usageSession();if(!visit)return;
  if(event==='bag_add')trackMeta('AddToCart',{content_ids:[slug],content_type:'product'},crypto.randomUUID());
  return fetch('/api/analytics/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...visit,event,intent:intent||'',path:window.location.pathname,...(slug?{slug}:{})}),keepalive:true,signal:AbortSignal.timeout(2000)}).catch(()=>{});
 }catch{/* Analytics never interrupts browsing or adding a card. */}
}
