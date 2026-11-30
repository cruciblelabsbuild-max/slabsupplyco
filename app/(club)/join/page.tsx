import CheckoutReturnStatus from "../../../components/club/CheckoutReturnStatus";
import {catalogSnapshot} from "../../../lib/inventory-catalog";
import {pricingSnapshot} from "../../../lib/card-pricing-store";
import {defaultCardPrices} from "../../../lib/card-pricing";
import {JoinBagSummary} from "../../../components/club/BagCheckout";
import {purchaseCard} from "../../../lib/card-checkout";
import CardPricing from "../../../components/CardPricing";
import {dollars} from "../../../lib/catalog";
import { redirect } from "next/navigation";
import { membershipForUser } from "../../../lib/member-subscription";
import { getMember } from "../../../lib/member-session";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import { billingConfig } from "../../../lib/billing-config";
import { enrollmentArrivalUrl } from "../../../lib/member-arrival";
import CheckoutButton from "../../../components/club/CheckoutButton";
import styles from "./join.module.css";
export const dynamic = "force-dynamic";
export const metadata = { title: "Become a member · Slab Supply Co." };
export default async function JoinPage({ searchParams }: { searchParams: Promise<{ canceled?: string; checkout?: string; identity?: string; next?: string;card?:string;bag?:string }> }) {
  const { canceled, checkout, identity, next, card:cardSlug,bag } = await searchParams;
  const card=purchaseCard(cardSlug,await pricingSnapshot().catch(()=>defaultCardPrices()),(await catalogSnapshot()).units);
  const config = billingConfig();
  const member = await getMember();
  if (member && (await membershipForUser(member.id)).state === "active-test") redirect(bag==="1"?"/checkout?bag=1&continue=1":card?`/checkout?card=${card.slug}&continue=1`:checkout === "continue" ? enrollmentArrivalUrl(next) : next === "trades" ? "/trade-ins#start-trade" : "/account");
  return <section className={`section-shell club-enrollment ${styles.enrollment}`}>
    <div className={`club-enrollment-copy ${styles.intro}`}>
      <Link className="club-back" href="/membership"><ArrowLeft size={14} /> Membership details</Link>
      <h1>Become a <em>member.</em></h1>
      <p>The annual membership for graded Pokémon collectors.</p>
    </div>
    <div className={styles.rateWrap}>
    <div className={styles.rings} aria-hidden="true"/>
    <div className={`club-enrollment-card ${styles.card}`}>
      {bag==="1"&&<JoinBagSummary/>}
      {card&&<div className="join-card-selection"><img src={card.image} alt={card.name}/><div><p className="eyebrow">Your card · {card.grade}</p><h2>{card.name}</h2><CardPricing retail={dollars(card.retail)} member={dollars(card.member)} savings={dollars(card.retail-card.member)}/></div></div>}
      <div className={styles.cardTop}><span className="status-pill coral">Annual membership</span><div className="membership-emblem" aria-hidden="true"><i/><b>✦</b></div></div>
      <CheckoutReturnStatus id={canceled} membership/>
      {canceled==="1"&&<p className="club-notice" role="status">You left checkout before completing it. No membership was activated.</p>}
      <CheckoutButton mode={config.mode} cardPriceCents={card?Math.round(card.member*100):undefined} card={bag==="1"?"bag":card?.slug} key={identity||"enroll"} ready={config.ready} signedIn={Boolean(member)} autoContinue={checkout==="continue"} next={next==="trades"?"trades":undefined} identity={identity==="sign-in"||identity==="sign-up"?identity:undefined}/>
      <Link className="club-text-link" href="/membership/terms">Renewal & cancellation details</Link>
    </div>
    </div>
    <ul className={styles.benefits} aria-label="Included with membership">
      <li><Check size={16}/><span>Below-retail member prices</span></li>
      <li><Check size={16}/><span>Up to 100% of fair market value in store credit<small>On qualifying trades.</small></span></li>
      <li><Check size={16}/><span>Monthly grail drops on the 15th</span></li>
      <li><Check size={16}/><span>One Collect-A-Con general-admission ticket<small>Per membership year, subject to availability.</small></span></li>
    </ul>
  </section>;
}
