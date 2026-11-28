"use client";
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {ArrowRight,ArrowLeft,RotateCcw,Sparkles,MailOpen,X} from 'lucide-react';
import Logo from '../../app/Logo';
import GradedCardImage from '../club/GradedCardImage';
import {useBag} from '../club/BagProvider';
import {LaunchCardPrices} from '../LaunchShelfCard';
import {countdown,nextMonthlyGrailRelease} from '../../lib/grail-release';
import {grailDateLabel,grailMonthLabel,grailCardState} from '../../lib/grail-presentation';
import type {GrailDrop} from '../../lib/grail-data';
import styles from './grail-discovery.module.css';
type Props={drop:GrailDrop|null;now:string;active:boolean;seen:string[];unavailable?:boolean};
export default function GrailDiscovery({drop,now,active,seen,unavailable}:Props){
 const [index,setIndex]=useState(0),[opened,setOpened]=useState(seen),[phase,setPhase]=useState<'closed'|'opening'|'open'>('closed');
 const [letterOpen,setLetterOpen]=useState(false);
 const letterDialog=useRef<HTMLDialogElement>(null),readLetterButton=useRef<HTMLButtonElement>(null);
 const replaying=useRef(false);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null),revealButton=useRef<HTMLButtonElement>(null),cardTitle=useRef<HTMLHeadingElement>(null);
 const bag=useBag(),card=drop?.cards[index],release=drop?.starts_at?{month:drop.month,startsAt:drop.starts_at}:nextMonthlyGrailRelease(new Date(now));
 const remaining=countdown(release.startsAt,new Date(now)),hasLaunched=Date.parse(now)>=Date.parse(release.startsAt);
 const revealed=!!card&&(opened.includes(card.slug)||phase==='open');
 const state=card&&drop?grailCardState(drop,card,new Date(now),bag.stock.find(s=>s.slug===card.slug)?.status||card.stock):'unavailable';
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 useEffect(()=>{const dialog=letterDialog.current;if(!dialog)return;if(letterOpen&&!dialog.open){dialog.scrollTop=0;dialog.showModal();}else if(!letterOpen&&dialog.open)dialog.close();},[letterOpen]);
 useEffect(()=>{if(!letterOpen)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=previous;};},[letterOpen]);
 useEffect(()=>{if(phase==='open'&&!letterOpen)readLetterButton.current?.focus({preventScroll:true});else if(replaying.current){revealButton.current?.focus({preventScroll:true});replaying.current=false;}},[phase,opened,letterOpen]);
 function move(direction:number){if(timer.current)clearTimeout(timer.current);setPhase('closed');setIndex(current=>Math.max(0,Math.min((drop?.cards.length||1)-1,current+direction)));}
 async function remember(slug:string){
  try{const response=await fetch('/api/grails/reveal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({month:drop!.month,slug})});if(!response.ok)throw Error();}catch{/* A failed save never hides an already discovered card. It remains retryable on the next visit. */}
 }
 function reveal(){
  if(!card||phase==='opening')return;
  const finish=()=>{setOpened(current=>current.includes(card.slug)?current:[...current,card.slug]);setPhase('open');setLetterOpen(true);void remember(card.slug);cardTitle.current?.focus({preventScroll:true});};
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
  setPhase('opening');timer.current=setTimeout(finish,2200);
 }
 return <section className={styles.discovery} aria-labelledby="current-grails">
  <header className={styles.heading}>
   <h2 id="current-grails">{grailMonthLabel(release.month)}’s grail.</h2>
   {!unavailable&&<div className={styles.countdown} role="timer" aria-live="off" aria-label={hasLaunched?'Release time reached':`Countdown to ${grailDateLabel(release.startsAt)}`}><span>{hasLaunched?'The drop':'Opens in'}</span>{hasLaunched?<strong className={styles.liveLabel}>{state==='live'?'Available now':state==='sold-out'?'Sold out':state==='reserved'?'In checkout':state==='ended'?'Drop closed':'Release day'}</strong>:<dl>{Object.entries(remaining).map(([label,value])=><div key={label}><dd>{String(value).padStart(2,'0')}</dd><dt><span aria-hidden="true">{label[0]}</span><span className="sr-only">{label}</span></dt></div>)}</dl>}</div>}
  </header>
  {unavailable?<p className={styles.notice} role="status">Release details couldn’t load. Please refresh to try again.</p>:card?<>
   <div className={styles.feature} data-revealed={revealed}>
    <div className={styles.art} data-phase={revealed?'open':phase}>
     <div className={styles.card} aria-hidden={!revealed&&phase!=='opening'}><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grade.split(' ')[0]} eager/></div>
     {!revealed&&<button ref={revealButton} className={styles.revealButton} onClick={reveal} disabled={phase==='opening'} aria-label={`Discover ${grailMonthLabel(release.month)}’s grail`}>
      <div className={styles.orbit} aria-hidden="true"><i/><i/><i/></div>
      <div className={styles.ball} aria-hidden="true"><div className={styles.ballTop}/><div className={styles.ballBottom}/><div className={styles.ballBand}/><div className={styles.ballButton}><Sparkles size={25} strokeWidth={1.2}/></div></div>
      <span className={styles.revealLabel}>{phase==='opening'?'':'Discover the grail'}{phase!=='opening'&&<ArrowRight size={16}/>}</span>
     </button>}
    </div>
    <div className={styles.story}>
     {revealed?<><p className={styles.meta}>{[card.year,card.set,card.grade].filter(Boolean).join(' · ')}</p><h3 ref={cardTitle} tabIndex={-1}>{card.name}</h3>
      <p className={styles.excerpt}>{card.description?.split('\n\n')[0]||'A card chosen for the artwork, the history, and the feeling of finding a new favorite.'}</p>
      <button ref={readLetterButton} className={styles.readLetter} onClick={()=>setLetterOpen(true)}><MailOpen size={22} strokeWidth={1.2}/><span>Read our letter<span>A note to our members</span></span><ArrowRight size={17}/></button>
      <div className={styles.cardActions}>
      {!drop.preview_only&&<LaunchCardPrices slug={card.slug} retail={card.retail} member={card.member}/>}
      {state==='live'?(active?<button className="button" onClick={()=>bag.add(card.slug)}>{bag.slugs.includes(card.slug)?'View bag':'Add to bag'}<ArrowRight size={16}/></button>:<Link className="button" href="/join">Become a member<ArrowRight size={16}/></Link>):state==='sold-out'?<p className={styles.notice}>This grail has found its collector.</p>:state==='reserved'?<p className={styles.notice}>This grail is in checkout.</p>:state==='ended'?<p className={styles.notice}>This drop has closed.</p>:null}
      <button className={styles.replay} onClick={()=>{replaying.current=true;setOpened(current=>current.filter(slug=>slug!==card.slug));setPhase('closed');revealButton.current?.focus();}}><RotateCcw size={12}/>Replay reveal</button>
     </div></>:<div className={styles.invitation}><span className="eyebrow">A note from our shelf</span><h3>A card with<br/><em>a story.</em></h3><p>Open this month’s selection and read our letter to members.</p></div>}
    </div>
   </div>
   {revealed&&<dialog ref={letterDialog} className={styles.letterDialog} aria-labelledby="grail-letter-title" onClose={()=>{setLetterOpen(false);readLetterButton.current?.focus({preventScroll:true});}} onClick={event=>{const box=event.currentTarget.getBoundingClientRect();if(event.target===event.currentTarget&&(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom))setLetterOpen(false);}}>
    <button type="button" className={styles.closeLetter} onClick={()=>setLetterOpen(false)} aria-label="Close letter"><X size={19}/></button>
    <article className={styles.letter} aria-label="A letter to members">
     <header className={styles.letterhead}><Logo/><span>{grailMonthLabel(release.month)} {release.month.slice(0,4)}<br/>A note to our members</span></header>
     <p className={styles.salutation}>Dear members,</p>
     <p className={styles.meta}>{[card.year,card.set,card.grade].filter(Boolean).join(' · ')}</p><h2 id="grail-letter-title">{card.name}</h2>
     <div className={styles.narrative}>{(card.description||'Every selection starts with a card we want to spend a little more time with. We chose this one for the artwork, its place in the hobby, and the feeling of making room for a new favorite. We hope you enjoy finding your own connection to it.').split('\n\n').map((paragraph,i)=><p key={i}>{paragraph}</p>)}</div>
     <p className={styles.signature}>Happy collecting,<br/><span>The Slab Supply Co. team</span></p>
    </article>
   </dialog>}
   {drop.cards.length>1&&<nav className={styles.cardNav} aria-label="Browse this drop"><span>{index+1} of {drop.cards.length}</span><button onClick={()=>move(-1)} disabled={index===0} aria-label="Previous grail"><ArrowLeft size={16}/></button><button onClick={()=>move(1)} disabled={index===drop.cards.length-1} aria-label="Next grail"><ArrowRight size={16}/></button></nav>}
  </>:<p className={styles.notice}>The next reveal opens on the 25th.</p>}

 </section>;
}
