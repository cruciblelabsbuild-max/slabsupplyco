import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import {membershipPromotion,membershipPromotionActive,annualMembership,membershipOfferMetadata} from '../lib/membership-plan';
import {verifyMembershipOffer,paidMembershipCents} from '../lib/membership-offer';
import {offerCoupon} from './fixtures/membership-offer';
import {bagCheckoutParams} from '../lib/bag-checkout';
import {bagCards,bagTotals} from '../lib/bag';
import {bagOrderFromSession} from '../lib/member-orders';
mock.timers.enable({apis:['Date'],now:Date.parse('2026-11-27T12:00:00Z')});

test('first-year promotion ends at the end of December 31 New York time; the regular renewal price remains $149',()=>{
 assert.equal(membershipPromotionActive(membershipPromotion.endsAt-1),true);assert.equal(membershipPromotionActive(membershipPromotion.endsAt),false);assert.equal(annualMembership.regularAmountCents,14900);assert.equal(annualMembership.amountCents,9900);
});
test('checkout refuses a perpetual, unscoped, expired, live, or wrong-value discount',async()=>{
 const price={product:'prod_annual'} as Stripe.Price;
 for(const coupon of [offerCoupon,{...offerCoupon,duration:'forever'},{...offerCoupon,applies_to:undefined},{...offerCoupon,applies_to:{products:['prod_cards']}},{...offerCoupon,valid:false},{...offerCoupon,livemode:true},{...offerCoupon,amount_off:100},{...offerCoupon,redeem_by:1}]){
  const stripe={coupons:{retrieve:async()=>coupon}} as unknown as Stripe;
  if(coupon===offerCoupon)await verifyMembershipOffer(stripe,price);else await assert.rejects(()=>verifyMembershipOffer(stripe,price));
 }
});
test('a discounted membership plus multiple cards keeps inventory, card prices and paid membership separate',()=>{
 const slugs=bagCards.slice(0,2).map(c=>c.slug),totals=bagTotals(slugs);
 const params=bagCheckoutParams({slugs,membership:true,priceId:'price_annual',origin:'https://www.slabsupply.co',userId:'user_one',customerId:'cus_one',reservationId:'fixture',expiresAt:1900000000});
 assert.deepEqual(params.discounts,[{coupon:membershipPromotion.couponId}]);
 const lines=params.line_items!.filter(c=>c.price_data).map(c=>({quantity:1,amount_subtotal:c.price_data!.unit_amount,price:{recurring:null,product:{...c.price_data!.product_data,deleted:false}}})) as unknown as Stripe.LineItem[];
 const session={id:'cs_test_promo',created:1,livemode:false,status:'complete',payment_status:'paid',currency:'usd',client_reference_id:'user_one',metadata:params.metadata,amount_subtotal:totals.memberCents+14900,amount_total:totals.memberCents+9900,total_details:{amount_discount:5000}} as unknown as Stripe.Checkout.Session;
 const order=bagOrderFromSession(session,lines,'user_one')!;assert.ok(order);assert.equal(order.membershipCents,9900);assert.equal(order.cardCents,totals.memberCents);assert.equal(order.totalCents,totals.memberCents+9900);
 assert.equal(bagOrderFromSession({...session,total_details:{amount_discount:0} as Stripe.Checkout.Session.TotalDetails},lines,'user_one'),null);
 assert.equal(bagCheckoutParams({slugs,membership:false,priceId:'price_annual',origin:'https://www.slabsupply.co',userId:'user_one',customerId:'cus_one',reservationId:'fixture',expiresAt:1900000000}).discounts,undefined);
 assert.equal(paidMembershipCents({metadata:{membership_cents:'14900'},total_details:null}),14900);
 assert.equal(paidMembershipCents({metadata:membershipOfferMetadata(),total_details:{amount_discount:5000} as Stripe.Checkout.Session.TotalDetails}),9900);
});

test('after the offer ends, new checkouts use the new annual price while legacy renewals retain14900',()=>{
 mock.timers.setTime(membershipPromotion.endsAt);
 try {
  assert.equal(annualMembership.amountCents,14999);
  assert.equal(annualMembership.regularAmountCents,14900);
  assert.equal(annualMembership.renewalCopy,"$149.99/year. Renews annually until canceled.");
  const params=bagCheckoutParams({slugs:[],membership:true,priceId:'price_annual',origin:'https://www.slabsupply.co',userId:'user_one',customerId:'cus_one',reservationId:'fixture',expiresAt:1900000000});
  assert.equal(params.discounts,undefined);assert.equal(params.metadata?.membership_discount_cents,undefined);assert.equal(params.subscription_data?.metadata?.initial_membership_cents,'14999');
 } finally {mock.timers.setTime(Date.parse('2026-11-27T12:00:00Z'));}
});
