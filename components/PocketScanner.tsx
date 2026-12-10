"use client";
import {Fragment,useCallback,useEffect,useId,useLayoutEffect,useRef,useState,type CSSProperties,type FormEvent} from 'react';
import {usePathname} from 'next/navigation';
import Link from 'next/link';
import {useUser} from '@clerk/nextjs';
import {ArrowRight,ArrowUp,Sparkles,X} from 'lucide-react';
import {useActiveMembership,useIdentityEnabled,useSessionExit} from './club/IdentityProvider';
import {newScannerVisit,restoreScannerVisit,scannerPathAllowed,scannerReminderMs,scannerReminderState,scannerChatHistory,scannerVisitExpired,scannerOfferMessageIndex,type ScannerMessage,type ScannerVisit} from '../lib/pocket-scanner-session';
import {scannerSurface,scannerConversation} from '../lib/pocket-scanner-conversation';
import {scannerViewportGeometry} from '../lib/pocket-scanner-viewport';
import styles from './PocketScanner.module.css';
const storageKey='ssc_pocket_scanner_v2';
let memoryVisit:ScannerVisit|null=null;
type Offer={available:boolean;code?:string;expiresAt?:number;identityKey?:string};
function ScannerIcon(){return <svg className={styles.device} width="31" height="34" viewBox="0 0 31 34" fill="none" aria-hidden="true"><path d="M6.1.8h18.8a5.3 5.3 0 0 1 5.3 5.3v20.7a6.4 6.4 0 0 1-6.4 6.4H6.1A5.3 5.3 0 0 1 .8 27.9V6.1A5.3 5.3 0 0 1 6.1.8Z" fill="#EFAD9D" stroke="#30325C" strokeWidth="1.4"/><path d="M25.7 2.2v23.4a4.9 4.9 0 0 1-4.9 4.9H3.3a4 4 0 0 0 3 1.3h17.3a5.3 5.3 0 0 0 5.3-5.3V6.1a4 4 0 0 0-3.2-3.9Z" fill="#BF5845" opacity=".2"/><rect x="4.2" y="8.1" width="21.1" height="14.7" rx="2.5" fill="#FBF7E9" stroke="#30325C"/><path d="M7.3 12.5h12.5" stroke="#30325C" strokeWidth="1.7"/><path d="M7.3 17.2h12.5" stroke="#D77C67" strokeWidth="1.7"/><circle cx="23.5" cy="4.5" r="1.9" fill="#B34531" stroke="#FFE4D6" strokeWidth=".8"/><path d="M6.8 27.8h11.4" stroke="#30325C" strokeWidth="1.9" strokeLinecap="round"/><path d="M11 30.3h11.4" stroke="#FFF3E6" strokeWidth="1.4" strokeLinecap="round"/></svg>;}
export default function PocketScanner(){return useIdentityEnabled()?<AuthenticatedScanner/>:<Scanner identityKey="guest"/>;}
function AuthenticatedScanner(){const {user,isLoaded}=useUser();const {leaving}=useSessionExit();return <Scanner identityKey={isLoaded?user?.id||'guest':'loading'} leaving={leaving}/>;}
function Scanner({identityKey,leaving=false}:{identityKey:string;leaving?:boolean}){
 const path=usePathname(),allowed=scannerPathAllowed(path)&&!leaving,activeMembership=useActiveMembership(),surface=scannerSurface(path),conversation=scannerConversation(surface);
 const panelId=`pocket-scanner-${useId()}`,headingId=`${panelId}-heading`;
 const [ready,setReady]=useState(false),[open,setOpen]=useState(false),[opening,setOpening]=useState(false),[beat,setBeat]=useState<'invite'|'reminder'|''>(''),[offer,setOffer]=useState<Offer>({available:false}),[messages,setMessages]=useState<ScannerMessage[]>([]),[input,setInput]=useState(''),[pending,setPending]=useState(false),[failed,setFailed]=useState(false),[copyStatus,setCopyStatus]=useState(''),[position,setPosition]=useState<CSSProperties>({}),[typing,setTyping]=useState(false);
 const viewportProbe=useRef<HTMLSpanElement>(null),composerInput=useRef<HTMLInputElement>(null);
 const dock=useRef<HTMLDivElement>(null),launcher=useRef<HTMLButtonElement>(null),closeButton=useRef<HTMLButtonElement>(null),code=useRef<HTMLInputElement>(null),body=useRef<HTMLDivElement>(null),safeArea=useRef<HTMLSpanElement>(null),visit=useRef<ScannerVisit>(newScannerVisit(0)),allowedRef=useRef(allowed),openRef=useRef(false),pendingRef=useRef(false),request=useRef<AbortController|null>(null),reminder=useRef<ReturnType<typeof setTimeout>|null>(null),motionTimer=useRef<ReturnType<typeof setTimeout>|null>(null),openingTimer=useRef<ReturnType<typeof setTimeout>|null>(null),focusFrame=useRef(0);
 useEffect(()=>{allowedRef.current=allowed;openRef.current=open;},[allowed,open]);
 const save=useCallback(()=>{visit.current.lastActiveAt=Date.now();memoryVisit=visit.current;try{sessionStorage.setItem(storageKey,JSON.stringify(visit.current));}catch{/* The visit still works when private browser storage is unavailable. */}},[]);
 const playBeat=useCallback((value:'invite'|'reminder')=>{if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;setBeat(value);if(motionTimer.current)clearTimeout(motionTimer.current);motionTimer.current=setTimeout(()=>setBeat(''),760);},[]);
 const armReminder=useCallback(()=>{
  if(reminder.current)clearTimeout(reminder.current);
  const state=scannerReminderState(visit.current,Date.now(),document.visibilityState==='visible');
  if(state==='none')return;
  if(state!=='wait'){visit.current.reminderDone=true;save();return;}
  reminder.current=setTimeout(()=>{const next=scannerReminderState(visit.current,Date.now(),document.visibilityState==='visible');visit.current.reminderDone=true;save();if(next==='play'&&allowedRef.current&&!openRef.current)playBeat('reminder');},Math.max(0,(visit.current.invitationStartedAt||0)+scannerReminderMs-Date.now()));
 },[playBeat,save]);
 useEffect(()=>{
  let raw:string|null=null;try{raw=sessionStorage.getItem(storageKey);}catch{}
  visit.current=restoreScannerVisit(raw||(memoryVisit?JSON.stringify(memoryVisit):null),Date.now());setMessages(visit.current.messages);setFailed(visit.current.failed);save();setReady(true);armReminder();
  return()=>{if(reminder.current)clearTimeout(reminder.current);if(motionTimer.current)clearTimeout(motionTimer.current);if(openingTimer.current)clearTimeout(openingTimer.current);window.cancelAnimationFrame(focusFrame.current);request.current?.abort();};
 },[armReminder,save]);
 useEffect(()=>{const frame=window.requestAnimationFrame(()=>{setOpen(false);setCopyStatus('');save();});return()=>window.cancelAnimationFrame(frame);},[path,save]);
 useEffect(()=>{
  const activity=()=>{
   const now=Date.now();
   if(scannerVisitExpired(visit.current,now)){
    request.current?.abort();request.current=null;pendingRef.current=false;openRef.current=false;
    if(reminder.current)clearTimeout(reminder.current);if(motionTimer.current)clearTimeout(motionTimer.current);
    visit.current=newScannerVisit(now);setOpen(false);setBeat('');setMessages([]);setFailed(false);setPending(false);setInput('');setCopyStatus('');save();
   }else if(now-visit.current.lastActiveAt>=15000)save();
  };
  const visibility=()=>{if(document.visibilityState==='visible')activity();};
  document.addEventListener('pointerdown',activity,{capture:true,passive:true});document.addEventListener('keydown',activity,{capture:true});window.addEventListener('scroll',activity,{passive:true});document.addEventListener('visibilitychange',visibility);
  return()=>{document.removeEventListener('pointerdown',activity,{capture:true});document.removeEventListener('keydown',activity,{capture:true});window.removeEventListener('scroll',activity);document.removeEventListener('visibilitychange',visibility);};
 },[save]);
 useEffect(()=>{
  if(!allowed)return;
  const startY=window.scrollY;
  const scroll=()=>{if(document.visibilityState!=='visible'||Math.abs(window.scrollY-startY)<28||visit.current.invitationStartedAt!==null||visit.current.openedEver)return;visit.current.invitationStartedAt=Date.now();if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)visit.current.reminderDone=true;save();playBeat('invite');armReminder();};
  window.addEventListener('scroll',scroll,{passive:true});return()=>window.removeEventListener('scroll',scroll);
 },[allowed,path,save,playBeat,armReminder]);
 useEffect(()=>{
  if(!allowed)return;
  const controller=new AbortController();
  void fetch('/api/membership/offer',{cache:'no-store',signal:controller.signal}).then(async response=>{if(!response.ok)throw Error();const value=await response.json() as Offer;if(!controller.signal.aborted)setOffer({available:!activeMembership&&value.available===true&&value.code==='SLAB10'&&Number.isFinite(value.expiresAt)&&Number(value.expiresAt)>Date.now(),code:'SLAB10',expiresAt:value.expiresAt,identityKey});}).catch(()=>{if(!controller.signal.aborted)setOffer({available:false});});
  return()=>controller.abort();
 },[allowed,path,identityKey,activeMembership]);
 useEffect(()=>{if(!offer.available||!offer.expiresAt)return;let timer:ReturnType<typeof setTimeout>;const expire=()=>{const remaining=Number(offer.expiresAt)-Date.now();if(remaining<=0){setOffer({available:false});return;}timer=setTimeout(expire,Math.min(2147483647,remaining));};expire();return()=>clearTimeout(timer);},[offer]);
 const close=useCallback((restoreFocus=true)=>{setOpen(false);setCopyStatus('');if(restoreFocus)focusFrame.current=window.requestAnimationFrame(()=>launcher.current?.focus({preventScroll:true}));},[]);
 useEffect(()=>{
  if(!open)return;
  closeButton.current?.focus({preventScroll:true});
  const keyboard=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!document.querySelector('dialog[open],[role="dialog"][aria-modal="true"]')){event.preventDefault();close();}};
  const outside=(event:PointerEvent)=>{if(window.matchMedia('(min-width:681px)').matches&&event.target instanceof Node&&!dock.current?.contains(event.target))close(false);};
  document.addEventListener('keydown',keyboard);document.addEventListener('pointerdown',outside,{capture:true});
  return()=>{document.removeEventListener('keydown',keyboard);document.removeEventListener('pointerdown',outside,{capture:true});};
 },[open,close]);
 useLayoutEffect(()=>{
  if(!allowed||!ready)return;
  let frame=0,keyboardSession=false,baselineHeight=0,baselineWidth=window.innerWidth;
  const settling=new Set<ReturnType<typeof setTimeout>>();
  const measure=()=>{
   frame=0;
   const mobile=window.matchMedia('(max-width:680px)').matches,v=window.visualViewport;
   const fallbackHeight=document.documentElement.clientHeight||window.innerHeight;
   const fixed=viewportProbe.current?.getBoundingClientRect()||{top:0,bottom:fallbackHeight,height:fallbackHeight};
   const height=v?.height||fixed.height,focused=document.activeElement===composerInput.current;
   if(Math.abs(window.innerWidth-baselineWidth)>80){baselineWidth=window.innerWidth;baselineHeight=Math.max(fixed.height,height);}
   if(!keyboardSession&&!focused)baselineHeight=Math.max(fixed.height,height);
   if(focused&&open){keyboardSession=true;baselineHeight=Math.max(baselineHeight,fixed.height,height);}
   const keyboardOpen=keyboardSession&&baselineHeight-height>120;
   const prioritizeChat=mobile&&open&&(focused||keyboardOpen);
   if(!focused&&!keyboardOpen)keyboardSession=false;
   const controls=[];
   for(const control of document.querySelectorAll('.mobile-bar,.member-mobile-nav')){
    const r=control.getBoundingClientRect(),style=getComputedStyle(control);
    if(r.height&&r.width&&style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity)>0&&style.position==='fixed')controls.push({top:r.top,bottom:r.bottom});
   }
   const safe=parseFloat(safeArea.current?getComputedStyle(safeArea.current).paddingBottom:'0')||0;
   const geometry=scannerViewportGeometry({mobile,frame:fixed,viewport:v?{offsetTop:v.offsetTop,height:v.height}:undefined,safeArea:safe,controls,prioritizeChat});
   const next={'--scanner-bottom':`${geometry.bottom}px`,'--scanner-height':`${geometry.maxHeight}px`} as CSSProperties;
   setPosition(previous=>previous['--scanner-bottom' as keyof CSSProperties]===next['--scanner-bottom' as keyof CSSProperties]&&previous['--scanner-height' as keyof CSSProperties]===next['--scanner-height' as keyof CSSProperties]?previous:next);
   setTyping(prioritizeChat);
  };
  const schedule=()=>{if(!frame)frame=window.requestAnimationFrame(measure);};
  // Safari may report the final keyboard viewport only after its focus animation.
  const settle=()=>{schedule();for(const delay of [80,250,500,900]){const timer=setTimeout(()=>{settling.delete(timer);schedule();},delay);settling.add(timer);}};
  const focus=(event:FocusEvent)=>{if(event.target instanceof Node&&dock.current?.contains(event.target))settle();};
  const resize=new ResizeObserver(schedule);if(viewportProbe.current)resize.observe(viewportProbe.current);for(const control of document.querySelectorAll('.mobile-bar,.member-mobile-nav'))resize.observe(control);
  const changes=new MutationObserver(schedule);changes.observe(document.body,{subtree:true,attributes:true,attributeFilter:['class','style','hidden','data-join-visible','data-typing'],childList:true});
  window.addEventListener('resize',schedule);window.addEventListener('orientationchange',settle);window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('pageshow',settle);
  document.addEventListener('focusin',focus);document.addEventListener('focusout',focus);
  window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule);window.visualViewport?.addEventListener('scrollend',settle);measure();
  return()=>{
   window.cancelAnimationFrame(frame);for(const timer of settling)clearTimeout(timer);resize.disconnect();changes.disconnect();
   window.removeEventListener('resize',schedule);window.removeEventListener('orientationchange',settle);window.removeEventListener('scroll',schedule);window.removeEventListener('pageshow',settle);
   document.removeEventListener('focusin',focus);document.removeEventListener('focusout',focus);
   window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);window.visualViewport?.removeEventListener('scrollend',settle);
  };
 },[allowed,ready,path,open]);
 useEffect(()=>{if(open&&body.current)body.current.scrollTo({top:body.current.scrollHeight,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});},[messages,pending,failed,open]);
 function show(){openRef.current=true;visit.current.openedEver=true;save();if(reminder.current)clearTimeout(reminder.current);setBeat('');setOpen(true);setOpening(true);openingTimer.current=setTimeout(()=>setOpening(false),420);}
 async function copy(){try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText('SLAB10');setCopyStatus('SLAB10 copied.');}catch{code.current?.focus();code.current?.select();setCopyStatus('Select and copy SLAB10 above.');}}
 async function send(message:string,history:ScannerMessage[],append:boolean){
  if(pendingRef.current||!message.trim())return;
  pendingRef.current=true;setPending(true);setFailed(false);setCopyStatus('');visit.current.failed=false;
  if(append){const next=[...visit.current.messages,{id:crypto.randomUUID(),role:'user' as const,content:message}].slice(-24);visit.current.messages=next;setMessages(next);setInput('');}save();
  const controller=new AbortController();request.current=controller;const timeout=setTimeout(()=>controller.abort(),20000);
  try{const response=await fetch('/api/pocket-scanner/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message,history:scannerChatHistory(history),surface}),signal:controller.signal});const result=await response.json() as {reply?:unknown;message?:string;offerRelevant?:unknown};if(!response.ok||typeof result.reply!=='string'||!result.reply.trim()||result.reply.length>3000)throw Error();const next=[...visit.current.messages,{id:crypto.randomUUID(),role:'assistant' as const,content:result.reply,offerContext:result.offerRelevant===true}].slice(-24);visit.current.messages=next;setMessages(next);save();}
  catch{if(request.current===controller){setFailed(true);visit.current.failed=true;save();}}
  finally{clearTimeout(timeout);if(request.current===controller){request.current=null;pendingRef.current=false;setPending(false);}}
 }
 function submit(event:FormEvent){event.preventDefault();const message=input.trim();if(!message||message.length>600)return;void send(message,[...visit.current.messages],true);}
 function retry(){const last=visit.current.messages.findLastIndex(m=>m.role==='user');if(last<0)return;void send(visit.current.messages[last].content,visit.current.messages.slice(0,last),false);}
 if(!allowed||!ready)return null;
 const contextualOfferIndex=scannerOfferMessageIndex(messages),eligibleOffer=offer.available&&offer.identityKey===identityKey&&!activeMembership;
 const contextualOffer=<div className={styles.offer}><p className={styles.bubble}>Here’s an extra <strong>$10 off your first year.</strong></p><div className={styles.code}><input ref={code} aria-label="Membership offer code" readOnly value="SLAB10" onFocus={event=>event.currentTarget.select()}/><button type="button" onClick={()=>void copy()}>Copy</button></div><p className={styles.terms}>For first-time paid members.</p>{copyStatus&&<p className={styles.copyStatus} role="status" aria-live="polite">{copyStatus}</p>}<Link href="/join?offer=SLAB10" className={styles.action} onClick={()=>close(false)}>Use SLAB10<ArrowRight size={16} aria-hidden="true"/></Link></div>;
 return <div ref={dock} className={styles.dock} style={position} data-pocket-scanner data-typing={typing?"true":undefined}>
  <span ref={viewportProbe} className={styles.viewportProbe} aria-hidden="true"/>
  <span ref={safeArea} className={styles.safeArea} aria-hidden="true"/>
  <button ref={launcher} className={styles.launcher} data-beat={beat||undefined} type="button" hidden={open} onClick={show} aria-label="Open Slab Supply chat" aria-expanded={open} aria-controls={panelId}><span className={styles.token}><ScannerIcon/></span><span className={styles.dots} aria-hidden="true"><i/><i/><i/></span></button>
  {open&&<section id={panelId} className={styles.panel} role="dialog" aria-modal="false" aria-labelledby={headingId} data-opening={opening||undefined}>
   <header className={styles.header}><span className={styles.token}><ScannerIcon/>{opening&&<Sparkles className={styles.glint} size={15} aria-hidden="true"/>}</span><span id={headingId} className={styles.title} role="heading" aria-level={2}>Slab Supply bot</span><button ref={closeButton} className={styles.close} type="button" onClick={()=>close()} aria-label="Close Slab Supply chat"><X size={18}/></button></header>
   <div ref={body} className={styles.body}>
    {messages.length===0&&<div className={styles.welcome}><p className={styles.bubble}>{conversation.welcome}</p><div className={styles.starters} role="group" aria-label="Conversation starters">{conversation.prompts.slice(0,2).map(prompt=><button type="button" key={prompt} disabled={pending} onClick={()=>void send(prompt,[...visit.current.messages],true)}>{prompt}</button>)}</div></div>}
    <div className={styles.messages} role="log" aria-live="polite" aria-relevant="additions text" aria-label="Slab Supply conversation">{messages.map((message,index)=><Fragment key={message.id}><div className={message.role==='user'?styles.userMessage:styles.reply}><span className={styles.srOnly}>{message.role==='user'?'You':'Slab Supply'}: </span>{message.content}</div>{index===contextualOfferIndex&&eligibleOffer&&contextualOffer}</Fragment>)}{pending&&<p className={styles.pending}>Checking the details<span aria-hidden="true">…</span></p>}</div>
    {failed&&<div className={styles.failure} role="status"><p>We couldn’t get a reply. Please try again.</p><button type="button" onClick={retry} disabled={pending}>Retry reply<ArrowRight size={13} aria-hidden="true"/></button></div>}
   </div>
   <form className={styles.composer} onSubmit={submit}><label className={styles.srOnly} htmlFor={`${panelId}-question`}>Ask about Slab Supply</label><input ref={composerInput} id={`${panelId}-question`} value={input} onChange={event=>setInput(event.target.value)} maxLength={600} placeholder={conversation.placeholder} autoComplete="off" enterKeyHint="send"/><button type="submit" disabled={pending||!input.trim()} aria-label={pending?'Waiting for Slab Supply reply':'Send question'}>{pending?<span className={styles.sendPending} aria-hidden="true"/>:<ArrowUp size={17} aria-hidden="true"/>}</button></form>
  </section>}
 </div>;
}
