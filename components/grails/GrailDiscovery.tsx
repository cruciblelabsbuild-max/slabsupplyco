"use client";
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {ArrowRight,ArrowLeft,Bell,Check,CalendarPlus,RotateCcw,Sparkles} from 'lucide-react';
import GradedCardImage from '../club/GradedCardImage';
import {useBag} from '../club/BagProvider';
import {LaunchCardPrices} from '../LaunchShelfCard';
import {countdown,nextMonthlyGrailRelease} from '../../lib/grail-release';
import {grailDateLabel,grailMonthLabel,grailCardState} from '../../lib/grail-presentation';
import type {GrailDrop} from '../../lib/grail-data';
import styles from './grail-discovery.module.css';
type Props={drop:GrailDrop|null;now:string;active:boolean;seen:string[];reminders:boolean;unavailable?:boolean};
export default function GrailDiscovery({drop,now,active,seen,reminders,unavailable}:Props){
 const [index,setIndex]=useState(0),[opened,setOpened]=useState(seen),[phase,setPhase]=useState<'closed'|'opening'|'open'>('closed');
 const [subscribed,setSubscribed]=useState(reminders),[saving,setSaving]=useState(false),[feedback,setFeedback]=useState('');
 const replaying=useRef(false);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null),revealButton=useRef<HTMLButtonElement>(null),cardTitle=useRef<HTMLHeadingElement>(null);
 const bag=useBag(),card=drop?.cards[index],release=drop?.starts_at?{month:drop.month,startsAt:drop.starts_at}:nextMonthlyGrailRelease(new Date(now));
 const remaining=countdown(release.startsAt,new Date(now)),hasLaunched=Date.parse(now)>=Date.parse(release.startsAt);
 const revealed=!!card&&(opened.includes(card.slug)||phase==='open');
 const state=card&&drop?grailCardState(drop,card,new Date(now),bag.stock.find(s=>s.slug===card.slug)?.status||card.stock):'unavailable';
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 useEffect(()=>{if(phase==='open')cardTitle.current?.focus({preventScroll:true});else if(replaying.current){revealButton.current?.focus({preventScroll:true});replaying.current=false;}},[phase,opened]);
 function move(direction:number){if(timer.current)clearTimeout(timer.current);setPhase('closed');setIndex(current=>Math.max(0,Math.min((drop?.cards.length||1)-1,current+direction)));}
 async function remember(slug:string){
  try{const response=await fetch('/api/grails/reveal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({month:drop!.month,slug})});if(!response.ok)throw Error();}catch{/* A failed save never hides an already discovered card. It remains retryable on the next visit. */}
 }
 function reveal(){
  if(!card||phase==='opening')return;
  const finish=()=>{setOpened(current=>current.includes(card.slug)?current:[...current,card.slug]);setPhase('open');void remember(card.slug);cardTitle.current?.focus({preventScroll:true});};
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
  setPhase('opening');timer.current=setTimeout(finish,1850);
 }
 async function toggleReminder(){
  if(saving)return;setSaving(true);setFeedback('');
  try{const response=await fetch('/api/email/preferences',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({grails:!subscribed})});if(!response.ok)throw Error();setSubscribed(!subscribed);setFeedback(subscribed?'Email reminders are off.':'Email reminders are on.');}catch{setFeedback('Your reminder could not be saved. Please try again.');}finally{setSaving(false);}
 }
 return <section className={styles.discovery} aria-labelledby="current-grails">
  <header className={styles.heading}><div><p className="eyebrow">The monthly reveal</p><h2 id="current-grails">{grailMonthLabel(release.month)}’s grail.</h2></div><p>Every month. The 25th. <span>{grailDateLabel(release.startsAt)}</span></p></header>
  {!unavailable&&<div className={styles.countdown} role="timer" aria-live="off" aria-label={hasLaunched?'Release time reached':`Countdown to ${grailDateLabel(release.startsAt)}`}><p>{hasLaunched?'The monthly grail drop':'The drop opens in'}</p>{hasLaunched?<strong className={styles.liveLabel}>{state==='live'?'Available now':state==='sold-out'?'Sold out':state==='reserved'?'In checkout':state==='ended'?'Drop closed':'Release day'}</strong>:<dl>{Object.entries(remaining).map(([label,value])=><div key={label}><dd>{String(value).padStart(2,'0')}</dd><dt>{label}</dt></div>)}</dl>}</div>}
  {unavailable?<p className={styles.notice} role="status">Release details couldn’t load. Please refresh to try again.</p>:card?<>
   <div className={styles.feature}>
    <div className={styles.art} data-phase={revealed?'open':phase}>
     <div className={styles.card} aria-hidden={!revealed&&phase!=='opening'}><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grade.split(' ')[0]} eager/></div>
     {!revealed&&<button ref={revealButton} className={styles.revealButton} onClick={reveal} disabled={phase==='opening'} aria-label={`Discover ${grailMonthLabel(release.month)}’s grail`}>
      <div className={styles.orbit} aria-hidden="true"><i/><i/><i/></div>
      <div className={styles.ball} aria-hidden="true"><div className={styles.ballTop}/><div className={styles.ballBottom}/><div className={styles.ballBand}/><div className={styles.ballButton}><Sparkles size={25} strokeWidth={1.2}/></div></div>
      <span className={styles.revealLabel}>{phase==='opening'?'':'Discover the grail'}{phase!=='opening'&&<ArrowRight size={16}/>}</span>
     </button>}
    </div>
    <div className={styles.story}>
     {revealed?<><p className={styles.meta}>{[card.year,card.set,card.grade].filter(Boolean).join(' · ')}</p><h3 ref={cardTitle} tabIndex={-1}>{card.name}</h3><div className={styles.narrative}>{(card.description||'A standout from the collection, chosen for the artwork, the history, and the feeling of finding a card you’ll want to keep.').split('\n\n').map((paragraph,i)=><p key={i}>{paragraph}</p>)}</div>
      {!drop.preview_only&&<LaunchCardPrices slug={card.slug} retail={card.retail} member={card.member}/>}
      {state==='live'?(active?<button className="button" onClick={()=>bag.add(card.slug)}>{bag.slugs.includes(card.slug)?'View bag':'Add to bag'}<ArrowRight size={16}/></button>:<Link className="button" href="/join">Become a member<ArrowRight size={16}/></Link>):state==='sold-out'?<p className={styles.notice}>This grail has found its collector.</p>:state==='reserved'?<p className={styles.notice}>This grail is in checkout.</p>:state==='ended'?<p className={styles.notice}>This drop has closed.</p>:<p className={styles.releaseNote}>Opens {grailDateLabel(release.startsAt)}</p>}
      <button className={styles.replay} onClick={()=>{replaying.current=true;setOpened(current=>current.filter(slug=>slug!==card.slug));setPhase('closed');revealButton.current?.focus();}}><RotateCcw size={12}/>Replay reveal</button>
     </>:<div className={styles.invitation}><span className="eyebrow">A find worth waiting for</span><h3>A little mystery.<br/><em>A future favorite.</em></h3><p>Discover this month’s selection, then make a little room on the shelf.</p><button className="club-text-link" onClick={reveal} disabled={phase==='opening'}>Reveal the grail<ArrowRight size={15}/></button></div>}
    </div>
   </div>
   {drop.cards.length>1&&<nav className={styles.cardNav} aria-label="Browse this drop"><span>{index+1} of {drop.cards.length}</span><button onClick={()=>move(-1)} disabled={index===0} aria-label="Previous grail"><ArrowLeft size={16}/></button><button onClick={()=>move(1)} disabled={index===drop.cards.length-1} aria-label="Next grail"><ArrowRight size={16}/></button></nav>}
  </>:<p className={styles.notice}>The next reveal opens on the 25th.</p>}
  {!unavailable&&<div className={styles.reminders}><div><span className="eyebrow">Make it a date</span><p>A reminder, right when it matters.</p></div><div className={styles.reminderActions}><button className="button button-outline" onClick={toggleReminder} disabled={saving||!active} aria-pressed={subscribed}>{subscribed?<Check size={15}/>:<Bell size={15}/>} {saving?'Saving…':subscribed?'Email reminders on':'Remind me by email'}</button><a href={`/api/grails/calendar?month=${release.month}`} className="club-text-link"><CalendarPlus size={15}/>Add to calendar</a></div><span className={styles.feedback} role="status">{feedback}</span></div>}
 </section>;
}
