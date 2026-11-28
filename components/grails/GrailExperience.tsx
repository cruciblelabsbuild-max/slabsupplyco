"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {ArrowRight,ArrowLeft,Check,Plus,X} from "lucide-react";
import GradedCardImage from "../club/GradedCardImage";
import GrailDiscovery from "./GrailDiscovery";
import {nextMonthlyGrailRelease} from "../../lib/grail-release";
import {grailDateLabel,grailMonthLabel} from "../../lib/grail-presentation";
import {grailCycle} from "../../lib/grail-cycle";
import type {GrailCandidate,GrailDrop,GrailInterest} from "../../lib/grail-data";
import styles from "./grails.module.css";
async function save(month:string,input:Record<string,unknown>):Promise<GrailInterest>{
 const response=await fetch("/api/grails/interests",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({month,...input})});
 const data=await response.json() as {interest?:GrailInterest;message?:string};
 if(!response.ok||!data.interest)throw Error(data.message||"Your interest could not be saved. Please try again.");
 return data.interest;
}
export default function GrailExperience({month,drop,candidates,interests,active,unavailable=false,now,seen=[]}:{month:string;drop:GrailDrop|null;candidates:GrailCandidate[];interests:GrailInterest[];active:boolean;unavailable?:boolean;now:string;seen?:string[]}){
 const router=useRouter(),[clock,setClock]=useState(now),refreshed=useRef("");
 useEffect(()=>{const timer=setInterval(()=>setClock(new Date().toISOString()),1000);return()=>clearInterval(timer);},[]);
 useEffect(()=>{const current=grailCycle(new Date(clock)).next;if(current!==month&&refreshed.current!==current){refreshed.current=current;router.refresh();}},[clock,month,router]);
 useEffect(()=>{if(drop&&drop.starts_at&&Date.parse(clock)>=Date.parse(drop.starts_at)&&Date.parse(now)<Date.parse(drop.starts_at)&&refreshed.current!==drop.starts_at){refreshed.current=drop.starts_at;router.refresh();}},[clock,drop,now,router]);
 const releaseDate=drop?.starts_at||nextMonthlyGrailRelease(new Date(clock)).startsAt;
 return <div className={`section-shell ${styles.page}`}>
  <header className={styles.intro}><p className="eyebrow">Monthly grail drops</p><h1>The cards you’ve<br/><em>been waiting for.</em></h1><p>A curated selection of standout graded Pokémon cards, available exclusively to Slab Supply members at member pricing.</p><p className={styles.logistics}>Monthly releases on the 25th · Next release {grailDateLabel(releaseDate)}</p></header>
  <GrailDiscovery key={`${drop?.month||"calendar"}:${seen.join("|")}`} drop={drop} now={clock} active={active} seen={seen} unavailable={unavailable}/>
  <section className={styles.future} aria-labelledby="next-grails" id="interests"><header className={styles.futureHeading}><div><h2 id="next-grails">Your next <em>grail.</em></h2><p className={styles.votingRules}>Vote for the cards you’d like us to find.</p></div></header>
   {!active&&!unavailable&&<p className={styles.access}>An active membership gives you a say in the next drop. <Link href="/join">Become a member<ArrowRight size={13}/></Link></p>}
   <div className={styles.voteShelf}><TierCarousel key={month} label="Member picks" cards={candidates} month={month} interests={interests} enabled={active&&!unavailable}/></div>
   {!candidates.length&&active&&!unavailable&&<p className={styles.noCandidates}>Have a particular card in mind? Suggest it below.</p>}
   {active&&!unavailable&&<Suggestions key={month} month={month} initial={interests.filter(i=>i.details&&i.active)}/>}
   <p className={styles.disclaimer}>Member picks help guide sourcing. Final cards, prices, and availability may vary.</p>
  </section>
 </div>;
}
function CandidateArt({card}:{card:GrailCandidate}){
 const image=card.image==="/cards/charizard-151-psa10-normalized.webp"?"/cards/grails/charizard-151.webp":card.image==="/cards/pikachu-grey-felt-psa10-normalized.webp"?"/cards/grails/pikachu-grey-felt.webp":card.image;
 return <GradedCardImage image={image} name={card.name} grade={card.grade} grader={card.grade.split(" ")[0]}/>;
}
function TierCarousel({label,cards,month,interests,enabled}:{label:string;cards:GrailCandidate[];month:string;interests:GrailInterest[];enabled:boolean}){
 const track=useRef<HTMLDivElement>(null),[index,setIndex]=useState(0),[visible,setVisible]=useState(3);
 useEffect(()=>{
  const element=track.current;if(!element)return;
  const update=()=>{const first=element.firstElementChild as HTMLElement|null;if(!first)return;const gap=parseFloat(getComputedStyle(element).columnGap)||0,step=first.offsetWidth+gap;setVisible(Math.max(1,Math.floor((element.clientWidth+gap)/step+.02)));setIndex(Math.max(0,Math.round(element.scrollLeft/step)));};
  update();const observer=new ResizeObserver(update);observer.observe(element);element.addEventListener('scroll',update,{passive:true});return()=>{observer.disconnect();element.removeEventListener('scroll',update);};
 },[cards.length]);
 function go(position:number){const element=track.current,first=element?.firstElementChild as HTMLElement|null;if(!element||!first)return;const gap=parseFloat(getComputedStyle(element).columnGap)||0;const target=Math.max(0,Math.min(Math.max(0,cards.length-visible),position));element.scrollTo({left:target*(first.offsetWidth+gap),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
 return <section className={styles.voteCarousel} aria-label={`${label} grail options`} aria-roledescription="carousel" tabIndex={0} onKeyDown={e=>{if((e.target as HTMLElement).closest('button,input,textarea,summary,a'))return;if(e.key==='ArrowLeft'){e.preventDefault();go(index-visible);}else if(e.key==='ArrowRight'){e.preventDefault();go(index+visible);}else if(e.key==='Home'){e.preventDefault();go(0);}else if(e.key==='End'){e.preventDefault();go(cards.length);}}}>
  <header className={styles.voteControls}><p>{grailMonthLabel(month)} voting</p><div><span aria-live="polite">{cards.length?visible===1?`${Math.min(index+1,cards.length)} of ${cards.length}`:`${Math.min(index+1,cards.length)}–${Math.min(index+visible,cards.length)} of ${cards.length}`:'0 cards'}</span><button type="button" onClick={()=>go(index-visible)} disabled={index===0} aria-label={`Previous ${label} candidates`}><ArrowLeft size={16}/></button><button type="button" onClick={()=>go(index+visible)} disabled={index>=cards.length-visible} aria-label={`Next ${label} candidates`}><ArrowRight size={16}/></button></div></header>
  <div ref={track} className={styles.voteTrack}>{cards.map(card=><div className={styles.voteSlide} key={card.id}><Candidate card={card} month={month} initial={interests.find(item=>item.candidate_id===card.id)} enabled={enabled}/></div>)}</div>
  {!cards.length&&<p className={styles.noCandidates}>{enabled?'Suggest a card below.':'No cards are listed for this vote.'}</p>}
 </section>;
}

function Candidate({card,month,initial,enabled}:{card:GrailCandidate;month:string;initial?:GrailInterest;enabled:boolean}){
 const [interest,setInterest]=useState(initial),[pending,setPending]=useState(false),[message,setMessage]=useState("");
 const selected=interest?.active===true;
 async function submit(active:boolean){if(pending)return;setPending(true);setMessage("");try{setInterest(await save(month,{candidateId:card.id,active}));setMessage(active?"":"Vote withdrawn.");}catch(error){setMessage(error instanceof Error?error.message:"Please try again.");}finally{setPending(false);}}
 return <article className={styles.candidate} data-selected={selected}><div className={styles.candidateArt}><CandidateArt card={card}/></div><div className={styles.candidateBody}><p className={styles.meta}>{card.set}</p><h3>{card.name}</h3><p className={styles.targetGrade}>Target grade · {card.grade}</p><form onSubmit={e=>{e.preventDefault();void submit(true);}}><div className={styles.voteActions}><button type="submit" className={`button ${styles.interestButton} ${selected?styles.selected:""}`} disabled={pending||!enabled||selected}>{pending?"Saving…":selected?<><Check size={15}/>Vote saved</>:<>Vote for this card<Plus size={15}/></>}</button>{selected&&<button type="button" className={styles.withdraw} disabled={pending} onClick={()=>void submit(false)}>Withdraw vote</button>}</div></form><p className={styles.feedback} role="status">{message}</p></div></article>;
}
function Suggestions({month,initial}:{month:string;initial:GrailInterest[]}){
 const [items,setItems]=useState(initial),[pending,setPending]=useState(false),[message,setMessage]=useState("");
 async function suggest(e:FormEvent<HTMLFormElement>){e.preventDefault();if(pending)return;const form=e.currentTarget,data=new FormData(form);setPending(true);setMessage("");try{const result=await save(month,{active:true,details:{name:data.get("name"),set:data.get("set"),grade:data.get("grade")}});setItems(prev=>[...prev.filter(i=>i.key!==result.key),result]);setMessage("Your suggestion is saved.");form.reset();}catch(error){setMessage(error instanceof Error?error.message:"Please try again.");}finally{setPending(false);}}
 async function withdraw(item:GrailInterest){setPending(true);setMessage("");try{await save(month,{active:false,details:item.details});setItems(prev=>prev.filter(i=>i.key!==item.key));setMessage("Suggestion withdrawn.");}catch(error){setMessage(error instanceof Error?error.message:"Please try again.");}finally{setPending(false);}}
 return <div className={styles.suggestions}><details><summary><span><strong>Looking for something else?</strong><small>Tell us which grail you want to see in a future vote.</small></span><span>Suggest a grail<ArrowRight size={17}/></span></summary><form onSubmit={suggest} className={styles.suggestionForm}><label>Card name<input name="name" required maxLength={120} placeholder="Card name & number"/></label><label>Set<input name="set" required maxLength={120} placeholder="Set or release"/></label><label>Preferred grade<input name="grade" required maxLength={40} placeholder="e.g. PSA 9"/></label><button className="button" disabled={pending}>Save suggestion<ArrowRight size={15}/></button></form></details>{items.length>0&&<div className={styles.savedSuggestions}><p className={styles.smallLabel}>Your suggestions</p>{items.map(item=><div key={item.key}><div><strong>{item.details!.name}</strong><span>{item.details!.set} · {item.details!.grade}</span></div><button disabled={pending} onClick={()=>void withdraw(item)} aria-label={`Withdraw ${item.details!.name}`}>Withdraw<X size={13}/></button></div>)}</div>}<p role="status" className={styles.feedback}>{message}</p></div>;
}
