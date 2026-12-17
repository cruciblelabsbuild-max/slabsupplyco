import {membershipMetadataPlan} from './membership-plan';
import {verifiedMembershipItem,type MembershipSubscriptionRecord} from './membership-subscription-core';
import {matchesStripeMode,matchesStripePhase} from "./stripe-mode";
// The return URL is not proof of payment. Only a matching Stripe session can
// confirm a completed test payment, and it never grants live member access.
export function checkoutStatus(session: {
  mode: string | null;
  metadata: Record<string, string> | null;
  livemode: boolean;
  status: string | null;
  payment_status: string;
  subscription: string | ({status:string}&Partial<MembershipSubscriptionRecord>) | null;
}) {
  const subscription = typeof session.subscription === "object" ? session.subscription : null;
  const ours = session.mode === "subscription" && membershipMetadataPlan(session.metadata)!==null && matchesStripePhase(session.metadata?.phase) && matchesStripeMode(session);
  const verified=subscription&&verifiedMembershipItem(subscription as MembershipSubscriptionRecord);
  const paid = ours && !!verified && verified.plan===membershipMetadataPlan(session.metadata) && session.status === "complete" && session.payment_status === "paid" && subscription?.status === "active";
  const pending = ours && session.status === "complete" && !paid && (!subscription || ["active", "incomplete", "trialing"].includes(subscription.status));
  return { paid: Boolean(paid), pending };
}
