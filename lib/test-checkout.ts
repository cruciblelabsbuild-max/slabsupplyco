import {matchesStripeMode,stripeMode} from "./stripe-mode";
import {verifyMembershipOffer} from "./membership-offer";
import { annualMembership } from "./membership-plan";
import {membershipOfferMetadata} from "./membership-plan";
import type Stripe from "stripe";
import { validAnnualPrice } from "./billing-config";
export async function createTestCheckout(stripe: Stripe, priceId: string, origin: string, requestKey: string, member: { id: string; email: string; customerId?: string }) {
  const price = await stripe.prices.retrieve(priceId);
  if (!matchesStripeMode(price) || !validAnnualPrice(price)) throw new Error(`The configured test Price must be an active USD ${annualMembership.regularDisplay} annual recurring price.`);
  await verifyMembershipOffer(stripe,price);
  const offer=membershipOfferMetadata();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    ...(member.customerId ? { customer: member.customerId } : { customer_email: member.email }),
    client_reference_id: member.id,
    ...(offer.membership_offer?{discounts:[{coupon:offer.membership_offer}]}:{}),
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${origin}/membership/welcome?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/join?canceled=1`,
    allowed_payment_method_types: ["card", "link"],
    billing_address_collection: "auto",
    saved_payment_method_options: { payment_method_save: "enabled" },
    metadata: { ...offer, membership: "founding-annual", phase: stripeMode(), clerk_user_id: member.id, membership_price: priceId },
    subscription_data: { metadata: { initial_membership_cents:String(Number(offer.membership_cents)-Number(offer.membership_discount_cents||0)), membership: "founding-annual", phase: stripeMode(), clerk_user_id: member.id } },
    custom_text: { submit: { message: `${stripeMode()==='test'?'Test membership only. No real payment. ':''}${annualMembership.renewalCopy}` } },
  }, { idempotencyKey: `founding-${member.id}-${requestKey}` });
  if (!session.url || !matchesStripeMode(session)) throw new Error("Stripe did not return a test checkout URL.");
  const url = new URL(session.url);
  if (url.protocol !== "https:" || url.hostname !== "checkout.stripe.com") throw new Error("Unexpected checkout destination.");
  return url.toString();
}
