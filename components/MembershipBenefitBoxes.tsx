'use client';
import {useEffect,useId,useRef,useState,type CSSProperties,type KeyboardEvent} from 'react';
import Link from 'next/link';
import type {MembershipPlan} from '../lib/membership-plan';
import {ArrowLeft,ArrowRight,Tickets} from 'lucide-react';
import GradedCardImage from './club/GradedCardImage';
import {useBag} from './club/BagProvider';
import {inventoryUnitsFor} from '../lib/member-selection';
import {dropState} from '../lib/grail-cycle';
import {membershipBenefitValue,sortMemberDealsBySavings} from '../lib/membership-showcase-value';
import type {membershipExamples} from '../lib/membership-examples';
import type {LaunchCard} from '../lib/launch-inventory';
import styles from './membership-benefits.module.css';
export type MembershipExamples=ReturnType<typeof membershipExamples>;
const money=(value:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Math.round(value));
const price=(value:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:Number.isInteger(value)?0:2}).format(value);
function CardExample({card,savings}:{card:LaunchCard;savings:number}){
 const [name,...details]=card.name.split(' · ');
 return <div className={styles.example}><div className={styles.art}><div className={styles.slab}><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grader}/></div></div><div className={styles.cardCopy}><h3>{name}</h3><p>{[...details,card.grade,card.slug==='launch-starters'?'Sequential':null].filter(Boolean).join(' · ')}</p><p className={styles.retail}>Est. retail {price(card.retail)}</p></div><dl className={styles.prices}><div><dt>Member price</dt><dd>{price(card.member)}</dd></div><div><dt>Est. savings</dt><dd>{money(savings)}</dd></div></dl></div>;
}
export default function MembershipBenefitBoxes({examples,homepage=false,plan='annual'}:{examples:MembershipExamples;homepage?:boolean;plan?:MembershipPlan}){
 const bag=useBag(),[trade,setTrade]=useState(300),[selectedSlug,setSelectedSlug]=useState<string|null>(null),[clock,setClock]=useState(examples.now),carousel=useRef<HTMLDivElement>(null),id=useId();
 useEffect(()=>{const timer=setInterval(()=>setClock(new Date().toISOString()),30000);return()=>clearInterval(timer);},[]);
 const stock=bag.stockReady?bag.stock:examples.initialStock;
 const available=(card:LaunchCard)=>inventoryUnitsFor(card.slug,bag.selection).some(unit=>stock.some(s=>s.slug===unit.slug&&s.status==='available'));
 const priced=(card:LaunchCard)=>({...card,...bag.standardPrices[card.slug]});
 const cards=sortMemberDealsBySavings(examples.deals.filter(available).map(priced));
 const index=Math.max(0,cards.findIndex(c=>c.slug===selectedSlug)),selected=cards[index]||null;
 const grail=examples.grail,featured=grail?priced(grail.card):null;
 const state=grail?dropState(available(grail.card)?'available':stock.find(s=>s.slug===grail.card.slug)?.status||'unavailable',grail.startsAt,grail.endsAt,new Date(clock)):'unavailable';
 const eligible=!!featured&&available(featured)&&(state==='upcoming'||state==='live');
 const value=membershipBenefitValue(eligible?featured:null,selected,trade);
 function move(direction:number){const target=Math.max(0,Math.min(cards.length-1,index+direction));carousel.current?.scrollTo({left:target*carousel.current.clientWidth,behavior:window.matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});}
 function keyboard(event:KeyboardEvent<HTMLDivElement>){if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();move(event.key==='ArrowRight'?1:-1);}}
 return <div className={styles.benefits}>
  <div className={styles.grid}>
   <section className={styles.box} aria-label='Monthly Grail Drops'><header><h2>Monthly Grail Drops</h2></header>{eligible&&featured?<CardExample card={featured} savings={value.grailSavings}/>:<p className={styles.empty}>The next grail will appear here when it’s available.</p>}</section>
   <section className={styles.box} aria-label='Member Deals'><header><h2>Member Deals</h2><div className='shelf-controls'><button type='button' aria-label='Previous member deal' disabled={index===0} onClick={()=>move(-1)}><ArrowLeft size={16}/></button><button type='button' aria-label='Next member deal' disabled={index>=cards.length-1} onClick={()=>move(1)}><ArrowRight size={16}/></button></div></header><div className={styles.carousel} ref={carousel} tabIndex={cards.length>1?0:-1} role='region' aria-label='Member deal value examples' aria-roledescription='carousel' onKeyDown={keyboard} onScroll={()=>{const el=carousel.current;if(el){const card=cards[Math.round(el.scrollLeft/el.clientWidth)];if(card)setSelectedSlug(card.slug);}}}>{cards.map((card,i)=><div className={styles.slide} key={card.slug} aria-hidden={i!==index}><CardExample card={card} savings={Math.max(0,Math.round(card.retail-card.member))}/></div>)}</div>{!selected&&<p className={styles.empty}>Our next member deals are on the way.</p>}</section>
   <section className={styles.box} aria-label='Up to 100% Trade in Credit'><header><h2>Up to 100% Trade in Credit</h2></header><div className={styles.trade}><div className={styles.range}><div><label htmlFor={id}>Trade value</label><output htmlFor={id}>{money(trade)}</output></div><input id={id} type='range' min='0' max='1000' step='5' value={trade} aria-valuetext={money(trade)} style={{'--range-progress':`${trade/10}%`} as CSSProperties} onChange={event=>setTrade(Number(event.target.value))}/></div><div className={styles.credit}><span>Added store credit</span><strong>+{money(value.additionalCredit)}</strong></div></div><p className={styles.tradeNote}>Based on fair market value of eligible trades.</p></section>
   <section className={styles.box} aria-label='Other Perks'><header><h2>Other Perks</h2></header><div className={styles.perk}><span className={styles.ticket}><Tickets size={20} strokeWidth={1.75} aria-hidden="true"/></span><p>Annual Collect-A-Con ticket</p><strong>{money(value.ticketValue)}</strong></div></section>
  </div>
  <div className={styles.total}><h2>{homepage?'Estimated annual membership value':'Estimated membership value'}</h2><strong aria-live='polite' aria-atomic='true'>{money(value.total)}</strong>{!homepage&&<Link href={`/join?plan=${plan}`} className={styles.secondaryJoin}>Become a member <ArrowRight size={16}/></Link>}</div>
  <p className={styles.disclosure}>Cards are sold separately and ship in their original certified holders. Estimated membership value includes potential card savings, the annual Collect-A-Con ticket, and additional trade-in credit compared with an illustrative 80% trade-in offer. Actual savings and trade-in offers may vary.</p>
 </div>;
}
