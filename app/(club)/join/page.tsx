import {selectedMembershipPlan} from "../../../lib/membership-plan";
import CheckoutReturnStatus from "../../../components/club/CheckoutReturnStatus";
import {catalogSnapshot} from "../../../lib/inventory-catalog";
import {pricingSnapshot} from "../../../lib/card-pricing-store";
import {defaultCardPrices} from "../../../lib/card-pricing";
import {purchaseCard} from "../../../lib/card-checkout";
import { redirect } from "next/navigation";
import { membershipForUser } from "../../../lib/member-subscription";
import { getMember } from "../../../lib/member-session";
import Link from "next/link";
import { Check } from "lucide-react";
import { billingConfig } from "../../../lib/billing-config";
import { enrollmentArrivalUrl } from "../../../lib/member-arrival";
import MembershipDetailsLink from "../../../components/club/MembershipDetailsLink";
import CheckoutButton from "../../../components/club/CheckoutButton";
import styles from "./join.module.css";
export const dynamic = "force-dynamic";
export const metadata = { title: "Become a member · Slab Supply Co." };
export default async function JoinPage({ searchParams }: { searchParams: Promise<{ canceled?: string; checkout?: string; identity?: string; next?: string;card?:string;bag?:string;ref?:string;offer?:string;plan?:string }> }) {
  const { canceled, checkout, identity, next, card:cardSlug,bag,ref,offer,plan:requestedPlan } = await searchParams;
  const plan=selectedMembershipPlan(requestedPlan);
  const card=purchaseCard(cardSlug,await pricingSnapshot().catch(()=>defaultCardPrices()),(await catalogSnapshot()).units);
  if(bag==="1"||card){const params=new URLSearchParams(bag==="1"?{bag:"1"}:{card:card!.slug});if(checkout==="continue")params.set("continue","1");if(identity==="sign-in"||identity==="sign-up")params.set("identity",identity);if(canceled)params.set("canceled",canceled);if(ref)params.set("ref",ref);if(offer)params.set("offer",offer);params.set("plan",plan);redirect(`/checkout?${params}`);}
  const config = billingConfig(process.env,plan);
  const member = await getMember();
  if (member && (await membershipForUser(member.id)).state === "active-test") {
    if(offer?.toUpperCase()==='SLAB10')return <section className="section-shell club-result"><p className="eyebrow">Your membership</p><h1>You’re already a member.</h1><p>SLAB10 is for first-time paid memberships. Your current membership is ready to use.</p><Link className="button" href="/account">Go to member home</Link></section>;
    redirect(checkout === "continue" ? enrollmentArrivalUrl(next,undefined,plan) : next === "trades" ? "/trade-ins#start-trade" : "/account");
  }
  return <section className={`section-shell club-enrollment ${styles.enrollment}`}>
    <div className={`club-enrollment-copy ${styles.intro}`}>
      <MembershipDetailsLink/>
      <h1>Become a <em>member.</em></h1>
      <p>The membership for graded Pokémon collectors.</p>
    </div>
    <div className={styles.rateWrap}>
    <div className={styles.rings} aria-hidden="true"/>
    <div className={`club-enrollment-card ${styles.card}`}>
      <CheckoutReturnStatus id={canceled} membership/>
      {canceled==="1"&&<p className="club-notice" role="status">You left checkout before completing it. No membership was activated.</p>}
      <CheckoutButton initialPlan={plan} initialOfferCode={offer} mode={config.mode} key={`${identity||"enroll"}-${plan}`} ready={config.ready} signedIn={Boolean(member)} autoContinue={checkout==="continue"} next={next==="trades"?"trades":undefined} identity={identity==="sign-in"||identity==="sign-up"?identity:undefined}/>
      <Link className="club-text-link" href="/membership/terms">Renewal & cancellation details</Link>
    </div>
    </div>
    <ul className={styles.benefits} aria-label="Included with membership">
      <li><Check size={16}/><span>Below-retail pricing on curated graded Pokémon cards</span></li>
      <li><Check size={16}/><span>Exclusive monthly grail drops at exceptional prices</span></li>
      <li><Check size={16}/><span>Up to 100% of fair market value in store credit on eligible trade-ins</span></li>
      <li><Check size={16}/><span>One Collect-A-Con general admission ticket included annually</span></li>
    </ul>
  </section>;
}
