import {browserTrackingBlocked,setTrackingPreferences,trackMeta} from './meta/client';
import {landingAttribution,visitCookie,visitUuid,type Attribution} from './attribution';
let memorySession='',lastActive=0,attribution:Attribution|undefined;
export function usageSession(){
 setTrackingPreferences();
 if(browserTrackingBlocked())return null;
 const now=Date.now();
 try{const saved=JSON.parse(sessionStorage.getItem('ssc_visit_context')||'null');if(saved&&visitUuid.test(saved.id)&&Number.isFinite(saved.at)&&now-saved.at<1800000){memorySession=saved.id;lastActive=saved.at;attribution=saved.attribution;}}catch{}
 if(!memorySession||now-lastActive>=1800000){memorySession=crypto.randomUUID();attribution=landingAttribution(window.location.href,document.referrer,/Mobi|Android|iPhone/.test(navigator.userAgent)?'mobile':/iPad|Tablet/.test(navigator.userAgent)?'tablet':'desktop');}
 lastActive=now;
 try{sessionStorage.setItem('ssc_visit_context',JSON.stringify({id:memorySession,at:now,attribution}));sessionStorage.setItem(visitCookie,memorySession);}catch{}
 document.cookie=`${visitCookie}=${memorySession}; Path=/; Max-Age=1800; SameSite=Lax; Secure`;
 return {session:memorySession,attribution};
}
export function recordUsage(event:'page_view'|'bag_add'|'signup_start'|'auth_complete'|'heartbeat',slug?:string){
 if(typeof window==='undefined'||document.visibilityState!=='visible'||window.location.pathname.startsWith('/trade-admin'))return;
 try{
  const visit=usageSession();if(!visit)return;
  if(event==='bag_add')trackMeta('AddToCart',{content_ids:[slug],content_type:'product'},crypto.randomUUID());
  void fetch('/api/analytics/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...visit,event,path:window.location.pathname,...(slug?{slug}:{})}),keepalive:true}).catch(()=>{});
 }catch{/* Analytics never interrupts browsing or adding a card. */}
}
