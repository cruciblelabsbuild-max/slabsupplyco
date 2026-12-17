import {validCheckoutText} from "./checkout-text";
import {cardUrl} from "./card-url";
import {matchesStripeMode,stripeMode} from "./stripe-mode";
import {verifyMembershipOffer} from "./membership-offer";
import {applyCardPrices,defaultCardPrices,type CardPrices} from "./card-pricing";
import {pricingSnapshot} from "./card-pricing-store";
import {membershipOfferMetadata} from "./membership-plan";
import type Stripe from "stripe";
import { annualMembership } from "./membership-plan";
import { validAnnualPrice } from "./billing-config";
import { memberSelection,type InventoryCard } from "./member-selection";
import { safeCardSlug } from "./card-intent";
export const purchaseCard = (slug: unknown,prices:CardPrices=defaultCardPrices(),selection:readonly InventoryCard[]=memberSelection) => safeCardSlug(slug) ? applyCardPrices(selection,prices).find(card => card.slug === slug) : undefined;
export async function createCardCheckout(stripe: Stripe, input: { slug: string; membership: boolean; priceId: string; origin: string; userId: string; customerId: string; key: string },prices?:CardPrices,selection:readonly InventoryCard[]=memberSelection) {
  const card = purchaseCard(input.slug,prices||await pricingSnapshot(),selection);
  if (!card) throw new Error("Card unavailable.");
  if (input.membership) {
    const price = await stripe.prices.retrieve(input.priceId);
    if (!matchesStripeMode(price) || !validAnnualPrice(price)) throw new Error("Annual membership price is unavailable.");
    await verifyMembershipOffer(stripe,price);
  }
  const priceKey=`${Math.round(card.retail*100)}-${Math.round(card.member*100)}`;
  const metadata:Record<string,string> = { kind: "card-order-v1", phase: stripeMode(), clerk_user_id: input.userId, card_slug: card.slug, card_name: card.name, card_grade: card.grade, card_image: card.image, retail_cents: String(Math.round(card.retail * 100)), card_cents: String(Math.round(card.member * 100)), ...(input.membership ? membershipOfferMetadata() : {membership_cents:"0"}), ...(input.membership ? { membership: "founding-annual", membership_price: input.priceId } : {}) };
  const session = await stripe.checkout.sessions.create(validCheckoutText({
    mode: input.membership ? "subscription" : "payment",
    customer: input.customerId,
    client_reference_id: input.userId,
    ...(metadata.membership_offer?{discounts:[{coupon:metadata.membership_offer}]}:{}),
    line_items: [
      ...(input.membership ? [{ price: input.priceId, quantity: 1 }] : []),
      { price_data: { currency: "usd", unit_amount: Math.round(card.member * 100), product_data: { name: `${card.name} · ${card.grade}`, images: [`${input.origin}${card.image}`], metadata: { card_slug: card.slug } } }, quantity: 1 },
    ],
    ...(input.membership ? { subscription_data: { metadata: { initial_membership_cents:String(Number(metadata.membership_cents)-Number(metadata.membership_discount_cents||0)), membership: "founding-annual", phase: stripeMode(), clerk_user_id: input.userId } } } : { payment_intent_data: { setup_future_usage: "off_session" as const, metadata } }),
    metadata,
    success_url: `${input.origin}/account/orders?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.origin}${cardUrl(card)}?canceled=1`,
    allowed_payment_method_types: ["card", "link"],
    billing_address_collection: "required",
    shipping_address_collection: { allowed_countries: ["US"] },
    customer_update: { address: "auto", name: "auto", shipping: "auto" },
    saved_payment_method_options: { payment_method_save: "enabled" },
    custom_text: { submit: { message: `${stripeMode()==='test'?'Test purchase. No real payment or card shipment.':''}${input.membership ? ` ${annualMembership.renewalCopy} The card is a one-time purchase.` : ""}` } },
  }), { idempotencyKey: input.membership ? `founding-${input.userId}-${input.key}-${priceKey}` : `card-${input.userId}-${card.slug}-${input.key}-${priceKey}` });
  if (!matchesStripeMode(session) || !session.url) throw new Error("Test checkout unavailable.");
  const url = new URL(session.url);
  if (url.protocol !== "https:" || url.hostname !== "checkout.stripe.com") throw new Error("Unexpected checkout destination.");
  return url.toString();
}
