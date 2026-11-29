"use client";
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {useBag} from './BagProvider';
export default function CheckoutReturnStatus({id,membership=false}:{id?:string;membership?:boolean}){
 const router=useRouter(),{refresh}=useBag();
 const [state,setState]=useState<'checking'|'released'|'review'>('checking');
 const [message,setMessage]=useState('Checking your checkout…');
 useEffect(()=>{
  if(!id||!/^[a-f0-9-]{36}$/.test(id))return;let stopped=false;
  try{sessionStorage.removeItem('ssc_membership_consent');}catch{/* A canceled checkout never resumes consent automatically. */}
  void fetch('/api/checkout/cancel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})}).then(async response=>{
   const result=await response.json() as {status?:string;destination?:string;message?:string};if(stopped)return;
   if(result.status==='paid'){
    const destination=result.destination||'/account/orders';
    if(/^\/membership\/welcome\?session_id=cs_(?:test|live)_[A-Za-z0-9_]+$/.test(destination)||destination==='/account/orders')router.replace(destination);
    return;
   }
   const released=response.ok&&result.status==='released';setState(released?'released':'review');
   setMessage(released?membership?'Checkout wasn’t completed. No membership was activated.':'Checkout wasn’t completed. Your bag is saved.':result.message||'Your payment needs a status check. Review your orders before trying again.');await refresh();
  }).catch(()=>{if(!stopped){setState('review');setMessage('We couldn’t confirm your checkout. Review your orders before trying again.');}});
  return()=>{stopped=true;};
 },[id,membership,refresh,router]);
 if(!id||!/^[a-f0-9-]{36}$/.test(id))return null;
 return <div className="checkout-return-status" data-state={state} role="status"><p>{message}</p>{state==='review'&&<Link href="/account/orders">View orders</Link>}</div>;
}
