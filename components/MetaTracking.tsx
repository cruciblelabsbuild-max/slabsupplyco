"use client";
import {useEffect,useState,useRef} from 'react';
import {usePathname} from 'next/navigation';
import {useUser} from '@clerk/nextjs';
import {metaPageAllowed} from '../lib/meta/core';
import {resolveCardAddress} from '../lib/card-url';
import {useBag} from './club/BagProvider';
import {useIdentityEnabled} from './club/IdentityProvider';
import {browserTrackingBlocked,setTrackingPreferences,disableMeta,enableMeta,trackMeta,excludeBrowser,pauseMeta} from '../lib/meta/client';
export default function MetaTracking(){return useIdentityEnabled()?<SessionTracking/>:<Tracking identity="guest"/>;}
function SessionTracking(){const {user,isLoaded}=useUser();return <Tracking identity={isLoaded?(user?.id||'guest'):null}/>;}
function Tracking({identity}:{identity:string|null}){
 const path=usePathname(),{selection,prices}=useBag(),[ready,setReady]=useState(''),lastView=useRef('');
 const card=path.startsWith('/shop/')?resolveCardAddress(selection,path.slice(6)):undefined,product=card?.productSlug||card?.slug;
 const price=product?prices[product]?.member:undefined;
 const key=identity?`${identity}:${path}`:'';
 useEffect(()=>{
  setTrackingPreferences();
  if(!identity||!metaPageAllowed(window.location.href)){pauseMeta();return;}
  if(browserTrackingBlocked()){disableMeta();return;}
  const abort=new AbortController();
  void fetch('/api/marketing/config',{cache:'no-store',signal:abort.signal}).then(async r=>r.ok?await r.json() as {enabled:boolean;pixelId:string;excluded?:boolean}:null).then(config=>{
   if(abort.signal.aborted)return;
   if(!config?.enabled){if(config?.excluded)excludeBrowser();else disableMeta();return;}
   enableMeta(config.pixelId);setReady(key);
  }).catch(()=>{});
  return()=>abort.abort();
 },[identity,path,key]);
 useEffect(()=>{
  if(!key||ready!==key)return;
  const view=()=>{
   if(document.visibilityState!=='visible'||lastView.current===key)return;
   lastView.current=key;trackMeta('PageView',{},crypto.randomUUID());
   if(product)trackMeta('ViewContent',{content_ids:[product],content_type:'product',...(price!==undefined?{currency:'USD',value:price}:{})},crypto.randomUUID());
  };
  view();document.addEventListener('visibilitychange',view);return()=>document.removeEventListener('visibilitychange',view);
 },[ready,key,product,price]);
 return null;
}
