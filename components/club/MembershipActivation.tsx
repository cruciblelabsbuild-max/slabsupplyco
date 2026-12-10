"use client";
import {saveEnrollmentCampaign} from "../../lib/enrollment-campaign";
import {saveEnrollmentReferral} from "../../lib/enrollment-referral";
import {useEffect,useState} from 'react';
import {Check,Clock3} from 'lucide-react';
import MemberArrival from './MemberArrival';
export default function MembershipActivation({sessionId,initialState,name}:{sessionId:string;name:string;initialState:'invalid'|'processing'|'confirmed'|'entered'}){
 const [memberName,setMemberName]=useState(name);
 const [state,setState]=useState(initialState),[busy,setBusy]=useState(false),[error,setError]=useState(''),[checkVisible,setCheckVisible]=useState(false),[entering,setEntering]=useState(false);
 useEffect(()=>{if(state==='entered'){window.location.replace('/account');return;}if(state!=='processing')return;let stopped=false;const timer=setInterval(()=>{void fetch('/api/membership/activation?session_id='+encodeURIComponent(sessionId),{cache:'no-store'}).then(async r=>r.ok?await r.json() as {state:typeof state;name?:string|null}:null).then(data=>{if(!stopped&&data){if(data.name)setMemberName(data.name);setState(data.state);}}).catch(()=>{});},2000);return()=>{stopped=true;clearInterval(timer);};},[state,sessionId]);
 // Start only after hydration and a visible painted frame, rather than during server rendering.
 useEffect(()=>{if(state!=='confirmed')return;let first=0,second=0;function show(){if(document.visibilityState!=='visible')return;first=requestAnimationFrame(()=>{second=requestAnimationFrame(()=>setCheckVisible(true));});}show();document.addEventListener('visibilitychange',show);return()=>{cancelAnimationFrame(first);cancelAnimationFrame(second);document.removeEventListener('visibilitychange',show);};},[state]);
 async function enter(){setBusy(true);setError('');try{const r=await fetch('/api/membership/activation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session_id:sessionId})});if(!r.ok)throw Error('Your membership could not open. Please try again.');const data=await r.json() as {name?:string|null};if(data.name)setMemberName(data.name);setEntering(true);}catch(e){setError(e instanceof Error?e.message:'Please try again.');setBusy(false);}}
 useEffect(()=>{if(state==='confirmed'||state==='entered')try{const mode=sessionId.startsWith('cs_live_')?'live':'test';saveEnrollmentReferral(sessionStorage,mode,'');saveEnrollmentCampaign(sessionStorage,mode,null);}catch{}},[state,sessionId]);
 const confirmed=state==='confirmed';
 if(entering)return <MemberArrival destination="/account" name={memberName} allowStoredTradeIntent={false} freshNavigation/>;
 return <section className="section-shell club-result membership-activation" aria-live="polite"><span className={confirmed?`club-result-icon membership-activation-check${checkVisible?" is-visible":""}`:"club-result-icon"} aria-hidden="true">{confirmed?<Check size={35}/>:<Clock3 size={35}/>}</span><h1>{confirmed?<>You’re officially<br/><em>a member.</em></>:state==='invalid'?<>We couldn’t confirm<br/><em>this checkout.</em></>:<>Confirming your<br/><em>membership.</em></>}</h1>{!confirmed&&<p>{state==='invalid'?"Check your checkout link or contact us for help.":"We’re verifying your payment. This page will update automatically when your membership is ready."}</p>}{confirmed&&<button className="button" disabled={busy} onClick={()=>void enter()}>{busy?'Opening member home…':'Go to member home'}</button>}{error&&<p role="alert">{error}</p>}</section>;
}
