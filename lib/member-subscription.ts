import {verifiedMembershipItem,type MembershipSubscriptionRecord} from './membership-subscription-core';
import {paidMembershipBenefitPeriod} from './membership-benefit-period';
import type {MembershipPlan} from './membership-plan';
import {stripeSecret,stripeCustomerField} from "./stripe-mode";
import {verifiedPrimaryEmail,canRedeemComplimentaryGrant,complimentaryPeriod} from "./complimentary-membership";
import {complimentaryGrant} from "./complimentary-membership-store";
import {cache} from "react";
import { clerkClient } from "@clerk/nextjs/server";
import { getStripe } from "./stripe";
import { membershipPeriod } from "./membership-period";
export function isOwnedTestMembership(subscription: {livemode:boolean;status:string;metadata:Record<string,string>|null}&Partial<MembershipSubscriptionRecord>,userId:string){
 return subscription.status==='active'&&subscription.metadata?.clerk_user_id===userId&&!!verifiedMembershipItem(subscription);
}
export type MembershipState={state:'active-test'|'none'|'unavailable';complimentary?:boolean;plan?:MembershipPlan;recurringCents?:number;interval?:'month'|'year';renewsAt?:number|null;activeUntil?:number|null;subscriptionId?:string;periodStart?:number|null;periodEnd?:number|null};
async function activeMembership(stripe:import('stripe').default,userId:string,subscriptions:import('stripe').default.Subscription[]):Promise<MembershipState>{
 const active=subscriptions.find(subscription=>isOwnedTestMembership(subscription,userId));
 if(!active)return {state:'none'};
 const item=verifiedMembershipItem(active)!;
 let benefits:{subscriptionId:string;periodStart:number|null;periodEnd:number|null}={subscriptionId:active.id,periodStart:null,periodEnd:null};
 try{benefits=await paidMembershipBenefitPeriod(stripe,userId,active,subscriptions);}catch{/* Ticket requests fail closed while paid card access remains available. */}
 return {state:'active-test',plan:item.plan,recurringCents:item.recurringCents,interval:item.interval,...membershipPeriod(active),...benefits};
}
export const membershipForUser=cache(async function membershipForUser(userId: string): Promise<MembershipState> {
  if (!/^user_[a-zA-Z0-9]+$/.test(userId)) return { state: "unavailable" };
  try {
    const user = await (await clerkClient()).users.getUser(userId);
    const email=verifiedPrimaryEmail(user);
    if(email){
      const grant=await complimentaryGrant(email);
      if(grant&&canRedeemComplimentaryGrant(user,grant,email))return complimentaryPeriod(userId,grant.granted_at);
    }
    stripeSecret();
    const stripe=getStripe();
    const customerId = user.privateMetadata[stripeCustomerField()];
    if (typeof customerId === "string") {
      const subscriptions = await stripe.subscriptions.list({ customer: customerId, status:"all", limit:100 });
      return activeMembership(stripe,userId,subscriptions.data);
    }
    const subscriptions=await stripe.subscriptions.search({query:`metadata['clerk_user_id']:'${userId}'`,limit:100});
    return activeMembership(stripe,userId,subscriptions.data);
  } catch { return { state: "unavailable" }; }
});
