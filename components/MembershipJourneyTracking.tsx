"use client";
import {useEffect,type RefObject} from 'react';
import {usePathname} from 'next/navigation';
import {recordUsage} from '../lib/usage-client';
type Exposure='membership_details_view'|'membership_summary_view';
export function observeMembershipExposure(target:Element,event:Exposure){
 let timer:ReturnType<typeof setTimeout>|undefined,recorded=false,visible=false;
 const cancel=()=>{if(timer)clearTimeout(timer);timer=undefined;};
 const update=()=>{cancel();if(recorded||!visible||document.visibilityState!=='visible')return;timer=setTimeout(()=>{if(document.visibilityState==='visible'&&visible){recorded=true;void recordUsage(event,undefined,'membership');}},750);};
 const observer=new IntersectionObserver(entries=>{const entry=entries[0];visible=entry.isIntersecting&&entry.intersectionRect.height>=Math.min(160,entry.boundingClientRect.height*.25);update();},{threshold:[0,.1,.25,.5,1]});
 observer.observe(target);document.addEventListener('visibilitychange',update);
 return()=>{cancel();observer.disconnect();document.removeEventListener('visibilitychange',update);};
}
export function useMembershipExposure(ref:RefObject<Element|null>,event:Exposure,enabled=true){const path=usePathname();useEffect(()=>{if(enabled&&ref.current)return observeMembershipExposure(ref.current,event);},[ref,event,enabled,path]);}
export default function MembershipJourneyTracking(){
 const path=usePathname();useEffect(()=>{
  if(path.startsWith('/trade-admin'))return;
  const section=path==='/'?document.getElementById('membership'):null;
  const cleanup=section?observeMembershipExposure(section,'membership_details_view'):undefined;
  const click=(event:MouseEvent)=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;const anchor=event.target instanceof Element?event.target.closest('a[href]'):null;if(!anchor)return;try{const url=new URL(anchor.getAttribute('href')||'',window.location.href);if(url.origin===window.location.origin&&url.pathname==='/join')void recordUsage('membership_cta_click',undefined,'membership');}catch{}};
  document.addEventListener('click',click,true);return()=>{cleanup?.();document.removeEventListener('click',click,true);};
 },[path]);return null;
}
