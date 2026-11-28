let memorySession="";
export function recordUsage(event:"page_view"|"bag_add",slug?:string){
 if(typeof window==="undefined"||document.visibilityState!=="visible"||navigator.doNotTrack==="1"||window.location.pathname.startsWith("/trade-admin"))return;
 try{
  let session=memorySession;try{session=sessionStorage.getItem("ssc_visit_v1")||session;}catch{/* Session-only memory works without storage. */}
  if(!session){session=crypto.randomUUID();memorySession=session;try{sessionStorage.setItem("ssc_visit_v1",session);}catch{}}
  void fetch("/api/analytics/events",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({session,event,path:window.location.pathname,...(slug?{slug}:{})}),keepalive:true}).catch(()=>{});
 }catch{/* Analytics never interrupts browsing or adding a card. */}
}
