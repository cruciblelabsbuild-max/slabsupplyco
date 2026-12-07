'use client';
import {useEffect,useRef,useState,type KeyboardEvent} from 'react';
import Link from 'next/link';
import {ArrowLeft,ArrowRight} from 'lucide-react';
import GradedCardImage from './club/GradedCardImage';
import {useBag} from './club/BagProvider';
import {membershipValue,membershipDealOrder} from '../lib/membership-showcase-value';
import {inventoryUnitsFor} from '../lib/member-selection';
import {grailMonthLabel} from '../lib/grail-presentation';
import {dropState} from '../lib/grail-cycle';
import {cardUrl} from '../lib/card-url';
import type {LaunchCard} from '../lib/launch-inventory';
import type {StockRecord} from '../lib/inventory';
import styles from '../app/(club)/membership/membership.module.css';
export type MembershipGrail={card:LaunchCard;month:string;startsAt:string;endsAt:string|null;previewOnly:boolean;stock:string};
const money=(amount:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Math.round(amount));
const cardMoney=(amount:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:Number.isInteger(amount)?0:2}).format(amount);
function Prices({card,savings=false}:{card:Pick<LaunchCard,'retail'|'member'>;savings?:boolean}){return <dl className={`${styles.prices} ${savings?styles.threePrices:''}`}><div><dt>Est. retail</dt><dd><s>{cardMoney(card.retail)}</s></dd></div><div><dt>Member price</dt><dd>{cardMoney(card.member)}</dd></div>{savings&&<div><dt>Est. savings</dt><dd>{money(Math.max(0,card.retail-card.member))}</dd></div>}</dl>;}
const Join=({light=false,className=''}:{light?:boolean;className?:string})=><Link className={`button${light?' button-light':''} ${className}`} href='/join'>Become a member <ArrowRight size={16}/></Link>;
export default function MembershipShowcase({deals,grail,initialStock,now,rate,regularRate,firstYear}:{deals:LaunchCard[];grail:MembershipGrail|null;initialStock:StockRecord[];now:string;rate:number;regularRate:number;firstYear:boolean}){
 const bag=useBag(),[index,setIndex]=useState(0),[clock,setClock]=useState(now),carousel=useRef<HTMLDivElement>(null);
 useEffect(()=>{const timer=setInterval(()=>setClock(new Date().toISOString()),30000);return()=>clearInterval(timer);},[]);
 const stock=bag.stockReady?bag.stock:initialStock;
 const priced=(card:LaunchCard)=>({...card,...bag.standardPrices[card.slug]});
 const cards=membershipDealOrder(deals.filter(card=>inventoryUnitsFor(card.slug,bag.selection).some(unit=>stock.some(s=>s.slug===unit.slug&&s.status==='available'))).map(priced));
 const selectedIndex=Math.min(index,Math.max(0,cards.length-1)),selected=cards[selectedIndex]||null,featured=grail?priced(grail.card):null;
 const grailStock=grail?inventoryUnitsFor(grail.card.slug,bag.selection).map(u=>stock.find(s=>s.slug===u.slug)?.status).find(s=>s==='available')||stock.find(s=>s.slug===grail.card.slug)?.status||grail.stock:'unavailable';
 const state=grail?dropState(grailStock,grail.startsAt,grail.endsAt,new Date(clock)):'unavailable';
 const grailAvailable=!!grail&&(state==='upcoming'||state==='live'),value=membershipValue(grailAvailable?featured:null,selected);
 const parts=featured?.name.split(' · ')||[],grailTitle=parts[0],grailDetail=[...parts.slice(1),featured?.grade].filter(Boolean).join(' · ');
 const status=!grail?'No scheduled grail':state==='upcoming'?`${new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'America/New_York'}).format(new Date(grail.startsAt))} at ${new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',hour12:true,timeZone:'America/New_York'}).format(new Date(grail.startsAt)).replace('12:00 PM','noon')} ET · Members only`:state==='live'?'Members-only drop · Available now':state==='sold-out'?'This grail has sold out':state==='ended'?'This drop has closed':'Release availability is being updated';
 function move(direction:number){const target=Math.max(0,Math.min(cards.length-1,selectedIndex+direction));carousel.current?.scrollTo({left:target*(carousel.current?.clientWidth||0),behavior:window.matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});}
 function keyboard(event:KeyboardEvent<HTMLDivElement>){if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();move(event.key==='ArrowRight'?1:-1);}}
 return <>
  <section className={`section-shell ${styles.hero}`}>
   <div className={styles.heroCopy}>
    <div className={styles.intro}><h1>The membership for graded Pokémon collectors.</h1><p>Member prices on handpicked cards, monthly grail drops, and one Collect-A-Con ticket each year.</p></div>
    <div className={styles.offer}><p className={styles.offerLabel}>Annual membership</p><div className={styles.rate}><strong>{money(rate)}</strong><span>{firstYear?'first year':'/ year'}</span></div><p className={styles.renewal}>{firstYear?`Then ${money(regularRate)}/year. `:''}Renews annually until canceled.</p><Join/><p className={styles.separate}>Cards sold separately.</p><a className={styles.estimateLink} href="#membership-value-heading">See how the {money(value.total)} estimate adds up ↓</a></div>
   </div>
   <div className={styles.heroCards}>
    {featured&&grail?<article className={styles.grail} aria-label={`Current grail: ${featured.name}`}><div className={styles.grailArt}><div className={styles.miniSlab}><GradedCardImage image={featured.image} name={featured.name} grade={featured.grade} grader={featured.grader} eager/></div></div><div className={styles.grailCopy}><p className={styles.kicker}>{grailMonthLabel(grail.month)}’s grail</p><h2>{grailTitle}</h2><p className={styles.cardMeta}>{grailDetail}</p><Prices card={featured} savings/><p className={styles.dropStatus}>{status}</p><p className={styles.holderNote}>Ships in its original {featured.grader} holder.</p></div></article>:<div className={styles.grail}><p>The next grail will appear here when it’s announced.</p></div>}

   </div>
  </section>
  <section className={styles.valueSection} aria-labelledby='membership-value-heading'><div className={`section-shell ${styles.valueLayout}`}>
   <div className={styles.valueIntro}><h2 id='membership-value-heading'>Est. membership value before trades</h2><p className={styles.valueTotal} aria-live='polite' aria-atomic='true'>{money(value.total)}</p><p className={styles.valueNote}>Based on buying both cards shown and using the included ticket.</p><Join light className={styles.desktopJoin}/></div>
   <div className={styles.breakdown}>
    <div className={styles.valueRow}><div><p className={styles.rowLabel}>{grailTitle||'Current grail'} estimated savings</p><p className={styles.rowNote}>{grailAvailable&&grail?`${grailMonthLabel(grail.month)}’s grail`:status}</p></div><p className={styles.amount}>{money(value.grailSavings)}</p></div>
    <div className={styles.valueRow}><div className={styles.rowMain}><p className={styles.rowLabel}>Selected member deal estimated savings</p>    <div className={styles.deals}>
     <header className={styles.dealHeader}><p className={styles.kicker}>Member deals</p><div className='shelf-controls' aria-label='Browse membership card examples'><button type='button' onClick={()=>move(-1)} aria-label='Previous member deal' disabled={selectedIndex===0}><ArrowLeft size={16}/></button><button type='button' onClick={()=>move(1)} aria-label='Next member deal' disabled={selectedIndex>=cards.length-1}><ArrowRight size={16}/></button></div></header>
     <div className={styles.carousel} ref={carousel} onScroll={()=>{if(carousel.current)setIndex(Math.round(carousel.current.scrollLeft/carousel.current.clientWidth));}} onKeyDown={keyboard} tabIndex={cards.length>1?0:-1} role='region' aria-roledescription='carousel' aria-label='Member deal examples'>
      {cards.map((card,i)=><article className={styles.deal} key={card.slug} aria-hidden={i!==selectedIndex} aria-label={`${card.name}, ${i+1} of ${cards.length}`}><Link className={styles.dealArt} href={cardUrl(card)} aria-label={`View ${card.name}`} tabIndex={i===selectedIndex?0:-1}><div className={styles.miniSlab}><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grader} eager={i===0}/></div></Link><div className={styles.dealCopy}><h3><Link href={cardUrl(card)} tabIndex={i===selectedIndex?0:-1}>{card.name}</Link></h3><p className={styles.cardMeta}>{card.grade}{card.slug==='launch-starters'?' · Sequential':''}</p></div><Prices card={card}/></article>)}
     </div>
     {!cards.length&&<p className={styles.empty}>Our next member deals are on the way.</p>}
    </div></div><p className={styles.amount}>{money(value.dealSavings)}</p></div>
    <div className={styles.valueRow}><div><p className={styles.rowLabel}>Annual Collect-A-Con ticket value</p><p className={styles.rowNote}>New Jersey Sunday general admission</p></div><p className={styles.amount}>{money(value.ticketValue)}</p></div>
   </div>
   <div className={styles.trade}><strong>Trade-in credit</strong><p>Up to 100% of fair market value in store credit on eligible trades.</p></div>
   <Join light className={styles.mobileJoin}/>
  </div></section>
 </>;
}
