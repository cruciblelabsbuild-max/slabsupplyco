import {matchesStripeMode,stripeSecret,stripeCustomerField} from "./stripe-mode";
import {verifiedPrimaryEmail,canRedeemComplimentaryGrant,complimentaryPeriod} from "./complimentary-membership";
import {complimentaryGrant} from "./complimentary-membership-store";
import {cache} from "react";
import { clerkClient } from "@clerk/nextjs/server";
import { getStripe } from "./stripe";
import { membershipPeriod } from "./membership-period";
export function isOwnedTestMembership(subscription: { livemode: boolean; status: string; metadata: Record<string, string> | null }, userId: string) {
  return matchesStripeMode(subscription) && subscription.status === "active" && subscription.metadata?.clerk_user_id === userId && subscription.metadata?.membership === "founding-annual";
}
function benefitPeriod(subscription:import('stripe').default.Subscription){const item=subscription.items.data.find(i=>i.price.recurring?.interval==='year');return {subscriptionId:subscription.id,periodStart:item?.current_period_start??null,periodEnd:item?.current_period_end??null};}
export const membershipForUser=cache(async function membershipForUser(userId: string): Promise<{ state: "active-test" | "none" | "unavailable"; complimentary?:boolean; renewsAt?: number | null; activeUntil?: number | null; subscriptionId?:string; periodStart?:number|null; periodEnd?:number|null }> {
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
      const active = subscriptions.data.find(subscription => isOwnedTestMembership(subscription, userId));
      return active ? { state: "active-test", ...membershipPeriod(active), ...benefitPeriod(active) } : { state: "none" };
    }
    const subscriptions = await stripe.subscriptions.search({ query: `metadata['clerk_user_id']:'${userId}' AND metadata['membership']:'founding-annual'`, limit: 100 });
    const active = subscriptions.data.find(subscription => isOwnedTestMembership(subscription, userId));
    return active ? { state: "active-test", ...membershipPeriod(active), ...benefitPeriod(active) } : { state: "none" };
  } catch { return { state: "unavailable" }; }
});
