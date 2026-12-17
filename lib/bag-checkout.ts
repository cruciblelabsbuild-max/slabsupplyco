import {priceCheckCards,type PriceCheckOffers} from "./price-check-core";
import {allocateCardOffer,type CardOfferQuote} from "./card-offer-core";
import {validCheckoutText} from "./checkout-text";
import {checkoutCancelPath} from "./checkout-presentation";
import {allocateCredit} from "./store-credit";
import {matchesStripeMode,stripeMode} from "./stripe-mode";
import {memberSelection,type InventoryCard} from "./member-selection";
import type {CardPrices} from "./card-pricing";
import {membershipOfferMetadata,membershipPlanQuote,type MembershipPlan} from "./membership-plan";
import type Stripe from "stripe";
import {bagTotals,checkoutSlugs} from "./bag";
export type BagCheckoutInput={plan?:MembershipPlan;quoteAt?:number;priceChecks?:PriceCheckOffers;cardOffer?:CardOfferQuote;membershipOffer?:Record<string,string>;creditCents?:number;referralCode?:string;slugs:string[];membership:boolean;priceId:string;origin:string;userId:string;customerId:string;reservationId:string;expiresAt:number;prices?:CardPrices;selection?:readonly InventoryCard[]};
export function bagCheckoutParams(input:BagCheckoutInput):Stripe.Checkout.SessionCreateParams{
 const plan=input.plan||'annual',quoteAt=input.quoteAt??Date.now(),quote=membershipPlanQuote(plan,quoteAt);
 if(input.membership&&plan==='monthly'&&input.membershipOffer)throw Error('This code applies to Annual membership.');
 const marker=plan==='monthly'?'monthly':quote.recurringCents===14900?'founding-annual':'annual';
 const slugs=input.slugs.length?checkoutSlugs(input.slugs,input.selection||memberSelection):[];
 if(!slugs.length&&!input.membership)throw new Error("Your bag is empty.");
 const totals=bagTotals(slugs,input.prices,input.selection||memberSelection);
 const originals=priceCheckCards(totals.cards,{});
 const discounted=input.cardOffer?allocateCardOffer(originals,input.cardOffer.discountCents):priceCheckCards(totals.cards,input.priceChecks||{});
 const priceCheckDiscount=discounted.reduce((s,c)=>s+c.priceCheckDiscountCents,0);
 const allocations=allocateCredit(discounted,input.creditCents||0);
 const cardCents=totals.memberCents-(input.cardOffer?.discountCents||priceCheckDiscount);
 if(input.cardOffer&&(input.cardOffer.subtotalCents!==totals.memberCents||input.cardOffer.totalCents!==cardCents))throw Error("Card offer changed. Review your bag.");
 const metadata:Record<string,string>={price_check_discount_cents:String(priceCheckDiscount),credit_cents:String(input.creditCents||0),...(input.referralCode?{referral_code:input.referralCode}:{}),kind:slugs.length?"bag-order-v2":"membership-v2",phase:stripeMode(),clerk_user_id:input.userId,reservation_id:input.reservationId,card_count:String(slugs.length),physical_card_count:String(totals.physicalCount),retail_cents:String(totals.retailCents),card_cents:String(cardCents),...(input.cardOffer?{card_offer_code:input.cardOffer.code,card_offer_revision:String(input.cardOffer.revision),card_original_cents:String(totals.memberCents),card_discount_cents:String(input.cardOffer.discountCents)}:{}),...(input.membership?(input.membershipOffer||membershipOfferMetadata(plan,quoteAt)):{membership_cents:"0"}),...(input.membership?{membership:marker,membership_plan:plan,membership_price:input.priceId,membership_interval:quote.interval,membership_recurring_cents:String(quote.recurringCents),membership_terms_version:input.membershipOffer?.membership_terms_version||quote.termsVersion}:{})};
 const paidCents=Number(metadata.membership_cents)-Number(metadata.membership_discount_cents||0);
 const renewal=`${paidCents<quote.recurringCents?`$${(paidCents/100).toFixed(2)} for the first ${quote.interval}, then $${quote.recurringCents/100}/${quote.interval}. `:`$${quote.recurringCents/100}/${quote.interval}. `}Renews ${plan==='monthly'?'monthly':'annually'} until canceled.`;
 return validCheckoutText({
  mode:input.membership?"subscription":"payment",customer:input.customerId,client_reference_id:input.userId,
  expires_at:input.expiresAt,
  ...(metadata.membership_offer?{discounts:[{coupon:metadata.membership_offer}]}:{}),
  line_items:[...(input.membership?[{price:input.priceId,quantity:1}]:[]),...allocations.map(card=>({price_data:{currency:"usd",unit_amount:card.cashCents,product_data:{name:`${card.name} · ${card.grade}`,images:[`${input.origin}${card.image}`],metadata:{original_member_cents:String(card.originalMemberCents),extra_discount_cents:String(card.priceCheckDiscountCents),final_card_cents:String(card.cashCents+card.creditCents),...("cardDiscountCents" in card?{card_discount_cents:String(card.cardDiscountCents)}:{}),credit_cents:String(card.creditCents),card_slug:card.slug,card_grade:card.grade,card_image:card.image,retail_cents:String(Math.round(card.retail*100))}}},quantity:1}))],
  ...(input.membership?{subscription_data:{metadata:{...(input.referralCode?{referral_code:input.referralCode}:{}),...membershipOfferMetadata(plan,quoteAt),...(input.membershipOffer||{}),reservation_id:input.reservationId,initial_membership_cents:String(Number(metadata.membership_cents)-Number(metadata.membership_discount_cents||0)),membership:marker,membership_plan:plan,membership_price:input.priceId,membership_interval:quote.interval,membership_recurring_cents:String(quote.recurringCents),membership_terms_version:metadata.membership_terms_version||quote.termsVersion,phase:stripeMode(),clerk_user_id:input.userId}}}:{payment_intent_data:{setup_future_usage:"off_session",metadata}}),
  metadata,
  success_url:!input.membership&&slugs.length?`${input.origin}/account/orders?session_id={CHECKOUT_SESSION_ID}`:`${input.origin}/membership/welcome?session_id={CHECKOUT_SESSION_ID}`,
  cancel_url:`${input.origin}${checkoutCancelPath(input.membership,slugs.length,input.reservationId,input.plan)}${metadata.membership_campaign_code==='SLAB10'?'&offer=SLAB10':''}`,
  allowed_payment_method_types:["card","link"],billing_address_collection:"required",
  ...(slugs.length?{shipping_address_collection:{allowed_countries:["US"] as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry[]}}:{}),
  customer_update:{address:"auto",name:"auto",...(slugs.length?{shipping:"auto" as const}:{})},
  saved_payment_method_options:{payment_method_save:"enabled"},
  custom_text:{submit:{message:`${input.cardOffer?`Card offer ${input.cardOffer.code}: $${(input.cardOffer.discountCents/100).toFixed(2)} off cards. Membership fees excluded. `:""}${metadata.membership_campaign_code==='SLAB10'?"First-year offer: $50.00 off. SLAB10: an extra $10.00 off your first paid annual membership. ":input.membershipOffer?`First-year offer: $${(Number(metadata.membership_base_discount_cents||0)/100).toFixed(2)} off. Code ${input.referralCode||"discount"}: an additional $${(Number(metadata.referral_discount_cents||0)/100).toFixed(2)} off membership. `:""}${stripeMode()==='test'?'Test checkout. No real payment or shipment.':''}${input.membership?` ${renewal} ${slugs.length?"Cards are one-time purchases.":""}`:""}`}},
 });
}
export function checkoutUrl(session:Pick<Stripe.Checkout.Session,"url"|"livemode">){
 if(!matchesStripeMode(session)||!session.url)throw new Error("Checkout unavailable.");
 const url=new URL(session.url);if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com")throw new Error("Unexpected checkout destination.");return url.toString();
}
