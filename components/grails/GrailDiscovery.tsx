"use client";
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {ArrowRight,ArrowLeft,RotateCcw,Sparkles} from 'lucide-react';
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
 const [index,setIndex]=useState(0),[opened,setOpened]=useState(seen),[phase,setPhase]=useState<'closed'|'opening'|'open'|'closing'>('closed');
 const replaying=useRef(false);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null),revealButton=useRef<HTMLButtonElement>(null),cardTitle=useRef<HTMLHeadingElement>(null);
 const bag=useBag(),card=drop?.cards[index],release=drop?.starts_at?{month:drop.month,startsAt:drop.starts_at}:nextMonthlyGrailRelease(new Date(now));
 const revealed=!!card&&(opened.includes(card.slug)||phase==='open');
 const showStory=revealed||phase==='opening';
 const state=card&&drop?grailCardState(drop,card,new Date(now),bag.stock.find(s=>s.slug===card.slug)?.status||card.stock):'unavailable';
 const remaining=countdown(release.startsAt,new Date(now));
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 useEffect(()=>{if(phase==='open')cardTitle.current?.focus({preventScroll:true});else if(replaying.current){revealButton.current?.focus({preventScroll:true});replaying.current=false;}},[phase,opened]);
 function move(direction:number){if(timer.current)clearTimeout(timer.current);setPhase('closed');setIndex(current=>Math.max(0,Math.min((drop?.cards.length||1)-1,current+direction)));}
 async function remember(slug:string){
  try{const response=await fetch('/api/grails/reveal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({month:drop!.month,slug})});if(!response.ok)throw Error();}catch{/* A failed save never hides an already discovered card. It remains retryable on the next visit. */}
 }
 function reveal(){
  if(!card||phase==='opening'||phase==='closing')return;
  const finish=()=>{setOpened(current=>current.includes(card.slug)?current:[...current,card.slug]);setPhase('open');void remember(card.slug);cardTitle.current?.focus({preventScroll:true});};
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
  setPhase('opening');timer.current=setTimeout(finish,2000);
 }
 function reset(){
  if(!card||phase==='opening'||phase==='closing')return;
  if(timer.current)clearTimeout(timer.current);
  const finish=()=>{replaying.current=true;setOpened(current=>current.filter(slug=>slug!==card.slug));setPhase('closed');};
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
  setPhase('closing');timer.current=setTimeout(finish,1400);
 }
 return <section className={styles.discovery} aria-labelledby="current-grails">
  {(unavailable||!card)&&<header className={styles.heading}><h2 id="current-grails">A card with <em>a story.</em></h2></header>}
  {unavailable?<p className={styles.notice} role="status">Release details couldn’t load. Please refresh to try again.</p>:card?<>
   <div className={styles.feature} data-revealed={revealed}>
    <div className={styles.art} data-phase={phase==='closing'?'closing':revealed?'open':phase}>
     <div className={styles.card} aria-hidden={!revealed&&phase!=='opening'}><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grade.split(' ')[0]} eager/></div>
     {(!revealed||phase==='closing')&&<button ref={revealButton} className={styles.revealButton} onClick={reveal} disabled={phase==='opening'||phase==='closing'} aria-label={`Discover ${grailMonthLabel(release.month)}’s grail`}>
      <div className={styles.orbit} aria-hidden="true"><i/><i/><i/></div>
      <div className={styles.ball} aria-hidden="true"><div className={styles.ballTop}/><div className={styles.ballBottom}/><div className={styles.ballBand}/><div className={styles.ballButton}><Sparkles size={25} strokeWidth={1.2}/></div></div>
      <span className={styles.revealLabel}>{phase==='opening'||phase==='closing'?'':'Discover the grail'}{phase!=='opening'&&phase!=='closing'&&<ArrowRight size={16}/>}</span>
     </button>}
    </div>
    <div className={styles.details}>
    <header className={styles.heading}>{showStory&&<p className={styles.meta}>{[card.year,card.set,card.grade].filter(Boolean).join(' · ')}</p>}<h2 id="current-grails" ref={cardTitle} tabIndex={-1}>{showStory?card.name:<>A card with <em>a story.</em></>}</h2></header>

     {showStory&&!drop.preview_only&&<div className={styles.purchasePrices}><LaunchCardPrices slug={card.slug} retail={card.retail} member={card.member}/></div>}
      <div className={styles.cardActions} hidden={!revealed&&state!=='upcoming'}>
      {state==='upcoming'&&<button type="button" className={`button ${styles.countdown}`} disabled aria-label={`Available ${grailDateLabel(release.startsAt)}`}><span>Available in</span><span className={styles.countdownUnits} aria-live="off">{Object.entries(remaining).map(([label,value])=><span key={label}><strong>{String(value).padStart(2,'0')}</strong><small><span aria-hidden="true">{label[0]}</span><span className="sr-only">{label}</span></small></span>)}</span></button>}
      {state==='live'?(active?<button className="button" onClick={()=>bag.add(card.slug)}>{bag.slugs.includes(card.slug)?'View bag':'Add to bag'}<ArrowRight size={16}/></button>:<Link className="button" href="/join">Become a member<ArrowRight size={16}/></Link>):state==='sold-out'?<p className={styles.notice}>This grail has found its collector.</p>:state==='reserved'?<p className={styles.notice}>This grail is in checkout.</p>:state==='ended'?<p className={styles.notice}>This drop has closed.</p>:null}
      <button hidden={!revealed} className={styles.replay} disabled={phase==='closing'} onClick={reset}><RotateCcw size={12}/>Replay reveal</button>
     </div>
    </div>
    <div className={styles.story} data-opening={phase==='opening'} data-closing={phase==='closing'}>
     {showStory?<>
      <article className={styles.inlineLetter} aria-label="A letter to members" tabIndex={0}>
       <header className={styles.letterhead}><Logo/><span>{grailMonthLabel(release.month)} {release.month.slice(0,4)}<br/>A note to our members</span></header>
       <p className={styles.salutation}>Dear members,</p>
       <div className={styles.narrative}>{(card.description||'Every selection starts with a card we want to spend a little more time with. We chose this one for the artwork, its place in the hobby, and the feeling of making room for a new favorite. We hope you enjoy finding your own connection to it.').split('\n\n').map((paragraph,i)=><p key={i}>{paragraph}</p>)}</div>
       <p className={styles.signature}>Happy collecting,<br/><span>The Slab Supply Co. team</span></p>
      </article>
     </>:null}
    </div>
   </div>
   {drop.cards.length>1&&<nav className={styles.cardNav} aria-label="Browse this drop"><span>{index+1} of {drop.cards.length}</span><button onClick={()=>move(-1)} disabled={index===0} aria-label="Previous grail"><ArrowLeft size={16}/></button><button onClick={()=>move(1)} disabled={index===drop.cards.length-1} aria-label="Next grail"><ArrowRight size={16}/></button></nav>}
  </>:<p className={styles.notice}>The next reveal opens on the 15th.</p>}

 </section>;
}
