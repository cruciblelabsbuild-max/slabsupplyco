"use client";
import {useEffect,useRef,useState,type ReactNode,type CSSProperties} from 'react';
import Link from 'next/link';
import {ArrowRight,ArrowLeft,Sparkles,RotateCcw,Flame,Droplets,Leaf,Zap,Moon,Snowflake,Feather,Mountain,type LucideIcon} from 'lucide-react';
import Logo from '../../app/Logo';
import FounderSignoff from '../FounderSignoff';
import GradedCardImage from '../club/GradedCardImage';
import {useBag} from '../club/BagProvider';
import {LaunchCardPrices} from '../LaunchShelfCard';
import {countdown,nextMonthlyGrailRelease} from '../../lib/grail-release';
import {grailDateLabel,grailMonthLabel,grailCardState} from '../../lib/grail-presentation';
import type {GrailDrop} from '../../lib/grail-data';
import styles from './grail-discovery.module.css';
const typeColors=new Map<LucideIcon,string>([[Leaf,'#86a082b3'],[Flame,'#dc826cb3'],[Droplets,'#729db6b3'],[Zap,'#bda052b3'],[Moon,'#9b83afb3'],[Snowflake,'#80a9adb3'],[Feather,'#9393adb3'],[Mountain,'#b2997ab3']]);
const fireColors=['#dc826ccc','#bc6255cc','#dc9a69cc','#ca735acc'];
const typePatterns=[[Leaf,Flame,Droplets,Zap,Moon,Snowflake,Feather,Mountain],[Moon,Zap,Snowflake,Leaf,Droplets,Flame,Mountain,Feather],[Droplets,Mountain,Feather,Flame,Snowflake,Moon,Zap,Leaf]];
type Props={drop:GrailDrop|null;now:string;active:boolean;seen:string[];unavailable?:boolean;intro?:ReactNode};
export default function GrailDiscovery({drop,now,active,unavailable,intro}:Props){
 const [index,setIndex]=useState(0),[phase,setPhase]=useState<'closed'|'opening'|'open'|'closing'>('closed');
 const replaying=useRef(false),storyRef=useRef<HTMLDivElement>(null);
 const [closingHeight,setClosingHeight]=useState(0);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null),revealButton=useRef<HTMLButtonElement>(null),cardTitle=useRef<HTMLHeadingElement>(null);
 const bag=useBag(),card=drop?.cards[index],release=drop?.starts_at?{month:drop.month,startsAt:drop.starts_at}:nextMonthlyGrailRelease(new Date(now));
 const revealed=!!card&&phase==='open';
 const showStory=revealed||phase==='opening'||phase==='closing';
 const state=card&&drop?grailCardState(drop,card,new Date(now),bag.stock.find(s=>s.slug===card.slug)?.status||card.stock):'unavailable';
 const remaining=countdown(release.startsAt,new Date(now));
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 useEffect(()=>{if(phase==='open')cardTitle.current?.focus({preventScroll:true});else if(replaying.current){revealButton.current?.focus({preventScroll:true});replaying.current=false;}},[phase]);
 function move(direction:number){if(timer.current)clearTimeout(timer.current);setPhase('closed');setIndex(current=>Math.max(0,Math.min((drop?.cards.length||1)-1,current+direction)));}
 async function remember(slug:string){
  try{const response=await fetch('/api/grails/reveal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({month:drop!.month,slug})});if(!response.ok)throw Error();}catch{/* A failed save never hides an already discovered card. It remains retryable on the next visit. */}
 }
 function reveal(){
  if(!card||phase!=='closed')return;
  const finish=()=>{setPhase('open');void remember(card.slug);cardTitle.current?.focus({preventScroll:true});};
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
  setPhase('opening');timer.current=setTimeout(finish,2000);
 }
 function reset(){
  if(!card||phase!=='open')return;
  if(timer.current)clearTimeout(timer.current);
  const finish=()=>{replaying.current=true;setPhase('closed');};
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
  setClosingHeight(storyRef.current?.getBoundingClientRect().height||0);
  setPhase('closing');timer.current=setTimeout(finish,1800);
 }
 return <section aria-labelledby="current-grails">
  <div className={styles.releaseHeader}>
   {intro}

  </div>
  <h2 id="current-grails" ref={cardTitle} tabIndex={-1} className="sr-only">{showStory&&card?card.name:'This month’s grail'}</h2>
  <div className={styles.discovery}>
  {unavailable?<p className={styles.notice} role="status">Release details couldn’t load. Please refresh to try again.</p>:card?<>
   <div className={styles.feature} data-phase={phase} data-revealed={revealed} aria-busy={phase==='opening'||phase==='closing'}>
    <div className={styles.typeBackdrop} data-type={(phase==="opening"||revealed)&&/charizard/i.test(card.name)?"fire":"mixed"} aria-hidden="true">{typePatterns.map((icons,row)=><div className={styles.typeRail} key={row}>{[0,1].map(copy=><div className={styles.typeGroup} key={copy}>{icons.map((Icon,i)=><span className={styles.typeSymbol} key={i}><Icon className={styles.mixedSymbol} style={{color:typeColors.get(Icon)}} size={40} strokeWidth={1.2}/><Flame className={styles.fireSymbol} style={{color:fireColors[(i+row)%fireColors.length]}} size={40} strokeWidth={1.2}/></span>)}</div>)}</div>)}</div>
    <div className={styles.art} data-phase={phase==='closing'?'closing':revealed?'open':phase}>
     <button type="button" className={styles.card} onClick={reset} disabled={!revealed} aria-label="Close grail reveal" aria-hidden={!revealed}><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grade.split(' ')[0]} eager/></button>
     {!revealed&&<button ref={revealButton} type="button" className={styles.revealButton} onClick={reveal} disabled={phase==='opening'||phase==='closing'} aria-label={`Discover ${grailMonthLabel(release.month)}’s grail`}>
      <div className={styles.orbit} aria-hidden="true"><i/><i/><i/></div>
      <div className={styles.ball} aria-hidden="true"><div className={styles.ballTop}/><div className={styles.ballBottom}/><div className={styles.ballBand}/><div className={styles.ballButton}><Sparkles size={25} strokeWidth={1.2}/></div></div>

     </button>}
    </div>
    {showStory&&<div className={styles.accent} data-closing={phase==='closing'} aria-hidden="true"/>}
    <div ref={storyRef} className={styles.story} style={{'--story-height':`${closingHeight}px`} as CSSProperties} data-opening={phase==='opening'} data-closing={phase==='closing'}>
     {showStory?<>
      <article className={styles.inlineLetter} aria-label="A letter to members">
       <div className={styles.letterContent} tabIndex={0}><header className={styles.letterhead}><Logo/><span><strong>{grailMonthLabel(release.month)} {release.month.slice(0,4)} Grail Drop</strong>A note to our members</span></header>
       <p className={styles.salutation}>Dear members,</p>
       <div className={styles.narrative}>{(card.description||'Every selection starts with a card we want to spend a little more time with. We chose this one for the artwork, its place in the hobby, and the feeling of making room for a new favorite. We hope you enjoy finding your own connection to it.').split('\n\n').map((paragraph,i)=><p key={i}>{paragraph}</p>)}</div>
       </div>
       <footer className={styles.letterFooter}><div className={styles.founders}><span className={styles.greeting}>Happy collecting,</span><FounderSignoff/></div>
       {!unavailable&&drop&&card&&<div className={styles.purchase}>
    {!drop.preview_only&&<div className={styles.purchasePrices}><LaunchCardPrices slug={card.slug} retail={card.retail} member={card.member}/></div>}
    <div className={`${styles.headerControls} ${state==='upcoming'?styles.upcomingControls:''}`}>
    <div className={styles.actionRow}>
    {state==='upcoming'&&<button type="button" className={`button ${styles.countdown}`} disabled aria-label={`Available ${grailDateLabel(release.startsAt)}`}><span>Available in</span><span className={styles.countdownUnits} aria-live="off">{Object.entries(remaining).map(([label,value])=><span key={label}>{String(value).padStart(2,'0')}<span className={styles.countdownSuffix} aria-hidden="true">{label[0]}</span><span className="sr-only">{label}</span></span>)}</span></button>}
    {state==='live'?(active?<button className="button" onClick={()=>bag.add(card.slug)}>{bag.slugs.includes(card.slug)?'View bag':'Add to bag'}<ArrowRight size={16}/></button>:<Link className="button" href="/join">Become a member<ArrowRight size={16}/></Link>):state==='sold-out'?<p className={styles.notice}>This grail has found its collector.</p>:state==='reserved'?<p className={styles.notice}>This grail is in checkout.</p>:state==='ended'?<p className={styles.notice}>This drop has closed.</p>:null}
    <button type="button" className={styles.resetButton} onClick={reset} disabled={!revealed} aria-label="Reset grail reveal" title="Close reveal"><RotateCcw size={17} strokeWidth={1.5}/></button>
    </div>
   </div></div>}
       </footer>
      </article>
     </>:null}
    </div>
   </div>
   {drop.cards.length>1&&<nav className={styles.cardNav} aria-label="Browse this drop"><span>{index+1} of {drop.cards.length}</span><button onClick={()=>move(-1)} disabled={index===0} aria-label="Previous grail"><ArrowLeft size={16}/></button><button onClick={()=>move(1)} disabled={index===drop.cards.length-1} aria-label="Next grail"><ArrowRight size={16}/></button></nav>}
  </>:<p className={styles.notice}>The next reveal opens on the 15th.</p>}

  </div>
 </section>;
}
