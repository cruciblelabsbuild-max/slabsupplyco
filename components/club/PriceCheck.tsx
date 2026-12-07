"use client";
import {useEffect,useRef,useState} from "react";
import {Check,Search} from "lucide-react";
import {useBag} from "./BagProvider";
import {usePriceConfirmation} from "./PriceConfirmation";
import {appliedPriceCheck} from "../../lib/price-confirmation-core";
import {dollars} from "../../lib/catalog";
import {priceSessionHeaders} from "../../lib/price-check-session";
import styles from './PriceCheck.module.css';
export default function PriceCheck({slug}:{slug:string}){
 const bag=useBag(),[stage,setStage]=useState(0),[state,setState]=useState<'idle'|'checking'|'confirmed'|'none'|'error'>('idle');const controller=useRef<AbortController|null>(null);
 const {holdPriceCheck}=bag,confirmation=usePriceConfirmation(),[debug,setDebug]=useState(false);
 useEffect(()=>{setDebug(new URLSearchParams(window.location.search).get('pricecheck-debug')==='1');},[]);
 useEffect(()=>()=>{controller.current?.abort();holdPriceCheck(slug,false);},[slug,holdPriceCheck]);
 const offer=bag.priceChecks[slug],saved=appliedPriceCheck(slug,offer,bag.standardPrices[slug])?offer:undefined,revealed=Boolean(saved)&&state!=='checking'&&!bag.priceCheckHolds[slug];
 useEffect(()=>{if(revealed)void fetch('/api/cards/price-check',{method:'POST',headers:{'Content-Type':'application/json',...priceSessionHeaders()},body:JSON.stringify({slug,revealed:true})}).catch(()=>{});},[slug,revealed]);
 async function check(){if(state==='checking'||controller.current)return;const request=new AbortController();controller.current=request;holdPriceCheck(slug,true);setState('checking');setStage(0);const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;const start=performance.now();const wait=async(ms:number)=>{if(!reduce)await new Promise<void>(resolve=>setTimeout(resolve,Math.max(0,ms-(performance.now()-start))));if(request.signal.aborted)throw Error('aborted');};try{
 const response=fetch('/api/cards/price-check',{method:'POST',headers:{'Content-Type':'application/json',...priceSessionHeaders()},body:JSON.stringify({slug}),signal:request.signal}).then(async r=>{if(!r.ok)throw Error();return r.json() as Promise<{offer:unknown}>;}).catch(()=>({offer:null,error:true}));
 await wait(1300);setStage(1);await wait(3000);const result=await response;if('error' in result)throw Error();if(!result.offer){setState('none');return;}setStage(3);
 // Start the reading pause after React has painted confirmation, not at the click.
 if(!reduce)await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(resolve,850))));
 if(request.signal.aborted)throw Error('aborted');const refreshed=(await bag.refresh())?.[slug];if(!appliedPriceCheck(slug,refreshed,bag.standardPrices[slug]))throw Error();if(request.signal.aborted)return;confirmation?.approve(refreshed);setState('confirmed');
 }catch{if(!request.signal.aborted)setState('error');}finally{if(controller.current===request){controller.current=null;holdPriceCheck(slug,false);}}}
 if(saved&&state!=='checking')return <><p className={styles.result} role="status"><Check size={14} aria-hidden="true"/><span ref={confirmation?.source} className={styles.savingsLine}>We found {dollars(saved.discountCents/100)} in extra savings. Your lower price is good for this visit.</span></p>{debug&&<aside className={styles.diagnostic}><button type="button" onClick={()=>confirmation?.approve(saved)}>Test animation</button><output aria-live="polite">Animation diagnostic: {confirmation?.diagnostic||'No product coordinator.'}</output></aside>}</>;
 if(!bag.priceCheckEligible.includes(slug)&&state==='idle')return null;
 if(state==='checking')return <div className={styles.panel} role="status" aria-live="polite">{['Pulling up our notes on this card…','Checking for extra savings…','Lower price confirmed'].slice(0,stage===3?3:stage+1).map((line,i)=>{const complete=stage===3||i<stage;return <div key={line} className={`${styles.reviewStep} ${i===2?styles.confirmed:complete?styles.complete:styles.active}`}>{complete?<Check className={styles.stepCheck} size={14}/>:<span className={styles.loader} aria-hidden="true"/>}<span>{line}</span></div>;})}</div>;
 if(state==='none')return <p className={styles.message} role="status">This is our best member price today.</p>;
 return <button type="button" className={styles.action} onClick={()=>void check()}><Search size={16}/>{state==='error'?'Couldn’t check the price. Try again.':'Check for a better price'}</button>;
}
