'use client';
import Link from 'next/link';
import {ArrowRight} from 'lucide-react';
import MembershipBenefitBoxes,{type MembershipExamples} from './MembershipBenefitBoxes';
import styles from '../app/(club)/membership/membership.module.css';
export default function MembershipShowcase({examples,rate,regularRate,firstYear}:{examples:MembershipExamples;rate:number;regularRate:number;firstYear:boolean}){
 const money=(amount:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(amount);
 return <div className={`section-shell ${styles.page}`}><section className={styles.hero}><div className={styles.intro}><h1>The membership for<br/><em>graded Pokémon<br/>collectors.</em></h1><p>Unlock below retail prices on handpicked graded cards, exclusive monthly grail drops, up to full market value on eligible trades, and an annual Collect-A-Con ticket.</p><a className={styles.valueLink} href="#membership-value">See what’s included ↓</a></div><div className={`price-card ${styles.rateCard}`}><div className='price-card-top'><span className='status-pill coral'>{firstYear?'First-year membership':'Annual membership'}</span><div className='membership-emblem' aria-hidden='true'><i/><b>✦</b></div></div><div className={`price ${styles.price}`}><strong>{money(rate)}</strong>{!firstYear&&<span>/ year</span>}</div><p className={styles.renewal}>{firstYear?`Then ${money(regularRate)}/year. `:''}Renews annually until canceled.</p><Link className='button' href='/join'>Become a member <ArrowRight size={16}/></Link></div></section><div id="membership-value" className={styles.valueBreakdown}><MembershipBenefitBoxes examples={examples}/></div></div>;
}
