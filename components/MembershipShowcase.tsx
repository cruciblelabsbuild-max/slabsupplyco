'use client';
import Link from 'next/link';
import {useState} from 'react';
import BillingPlanSelector from './BillingPlanSelector';
import {membershipPlanQuote,selectedMembershipPlan,type MembershipPlan} from '../lib/membership-plan';
import {ArrowRight} from 'lucide-react';
import MembershipBenefitBoxes,{type MembershipExamples} from './MembershipBenefitBoxes';
import styles from '../app/(club)/membership/membership.module.css';
export default function MembershipShowcase({examples,initialPlan}:{examples:MembershipExamples;initialPlan?:MembershipPlan}){
 const [plan,setPlan]=useState<MembershipPlan>(()=>selectedMembershipPlan(initialPlan)),quote=membershipPlanQuote(plan);
 const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100?2:0}).format(cents/100);
 const introductory=quote.membershipCents<quote.regularCents,interval=plan==='monthly'?'month':'year';
 const renewal=`${introductory?`Then ${money(quote.regularCents)}/${interval}. `:''}Renews ${plan==='monthly'?'monthly':'annually'} until canceled.`;
 return <div className={`section-shell ${styles.page}`}><section className={styles.hero}><div className={styles.intro}><h1>The membership for<br/><em>graded Pokémon<br/>collectors.</em></h1><p>Unlock below retail prices on handpicked graded cards, exclusive monthly grail drops, up to full market value on eligible trades, and an annual Collect-A-Con ticket.</p><a className={styles.valueLink} href="#membership-value">See what’s included ↓</a></div><div className={`price-card ${styles.rateCard}`}><div className='price-card-top'><BillingPlanSelector value={plan} onChange={setPlan}/><div className='membership-emblem' aria-hidden='true'><i/><b>✦</b></div></div><div aria-live='polite' aria-atomic='true'><div className={`price ${styles.price}`}><strong>{money(quote.membershipCents)}</strong><span>{introductory?`first ${interval}`:`/ ${interval}`}</span></div><p className={styles.renewal}>{renewal}</p></div><Link className='button' href={`/join?plan=${plan}`}>Become a member <ArrowRight size={16}/></Link></div></section><div id="membership-value" className={styles.valueBreakdown}><MembershipBenefitBoxes examples={examples} plan={plan}/></div></div>;
}
