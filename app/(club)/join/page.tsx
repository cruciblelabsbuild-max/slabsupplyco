import CheckoutReturnStatus from "../../../components/club/CheckoutReturnStatus";
import {catalogSnapshot} from "../../../lib/inventory-catalog";
import {pricingSnapshot} from "../../../lib/card-pricing-store";
import MembershipPrice from "../../../components/MembershipPrice";
import {defaultCardPrices} from "../../../lib/card-pricing";
import {JoinBagSummary} from "../../../components/club/BagCheckout";
import {purchaseCard} from "../../../lib/card-checkout";
import CardPricing from "../../../components/CardPricing";
import {dollars} from "../../../lib/catalog";
import { annualMembership } from "../../../lib/membership-plan";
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
    <div className="club-enrollment-copy">
      <Link className="club-back" href="/membership"><ArrowLeft size={14} /> Membership, explained</Link>
      <h1>You’re one step away<br /><em>from better collecting.</em></h1>
    </div>
    <div className={`club-enrollment-card ${styles.card}`}>
      {bag==="1"&&<JoinBagSummary/>}
      {card&&<div className="join-card-selection"><img src={card.image} alt={card.name}/><div><p className="eyebrow">Your card · {card.grade}</p><h2>{card.name}</h2><CardPricing retail={dollars(card.retail)} member={dollars(card.member)} savings={dollars(card.retail-card.member)}/></div></div>}
      <div className={styles.cardTop}><span className="status-pill coral">Annual membership</span><div className="membership-emblem" aria-hidden="true"><i/><b>✦</b></div></div>
      <div className={`price ${styles.price}`}><MembershipPrice large/><span>{annualMembership.amount<annualMembership.regularAmount?"USD / first year":"USD / year"}</span></div>
      <ul className={styles.benefits} aria-label="Included with membership">
        <li><Check size={16}/><span>Below-retail prices on graded Pokémon cards.</span></li>
        <li><Check size={16}/><span>Up to 100% of fair market value in trade credit on eligible slabs.</span></li>
        <li><Check size={16}/><span>Monthly grail drops and one Collect-A-Con general-admission ticket each year.</span></li>
      </ul>
      <p className="club-renewal">{annualMembership.renewalCopy} {card?"Your card is a one-time purchase.":"Card purchases are separate."}</p>
      <CheckoutReturnStatus id={canceled} membership/>
      {canceled==="1"&&<p className="club-notice" role="status">You left checkout before completing it. No membership was activated.</p>}
      <CheckoutButton mode={config.mode} cardPriceCents={card?Math.round(card.member*100):undefined} card={bag==="1"?"bag":card?.slug} key={identity||"enroll"} ready={config.ready} signedIn={Boolean(member)} autoContinue={checkout==="continue"} next={next==="trades"?"trades":undefined} identity={identity==="sign-in"||identity==="sign-up"?identity:undefined}/>
      <Link className="club-text-link" href="/membership/terms">Renewal & cancellation details</Link>
    </div>
  </section>;
}
