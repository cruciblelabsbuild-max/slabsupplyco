import {test,mock} from 'node:test';import assert from 'node:assert/strict';import type Stripe from 'stripe';
import {referralOfferMetadata,validReferralOffer} from '../lib/referral-offer';import {ensureReferralCoupon} from '../lib/affiliate-discounts';import {paidMembershipCents} from '../lib/membership-offer';import {bagCheckoutParams} from '../lib/bag-checkout';import {bagCards,bagTotals} from '../lib/bag';import {bagOrderFromSession} from '../lib/member-orders';import {affiliateMutation} from '../lib/affiliate-input';
mock.timers.enable({apis:['Date'],now:Date.parse('2026-11-28T12:00:00Z')});
test('a referral discount reduces the promotional first-year fee, preserving card prices and annual renewal',()=>{
 const offer=referralOfferMetadata('prod_membership',1000);assert.equal(offer.membership_discount_cents,'6000');assert.equal(validReferralOffer(offer),true);
 const slugs=bagCards.slice(0,2).map(c=>c.slug),totals=bagTotals(slugs),params=bagCheckoutParams({slugs,membership:true,priceId:'price_annual',origin:'https://www.slabsupply.co',userId:'user_one',customerId:'cus_one',reservationId:'fixture',expiresAt:1900000000,referralCode:'JAMIE',membershipOffer:offer});
 assert.equal(params.line_items?.[0].price,'price_annual');assert.equal(params.subscription_data?.metadata?.initial_membership_cents,'8900');assert.equal(params.subscription_data?.metadata?.referral_code,'JAMIE');assert.deepEqual(params.discounts,[{coupon:offer.membership_offer}]);assert.match((params.custom_text?.submit as {message:string}).message,/\$89.00 for the first year, then \$149/);
 const lines=params.line_items!.filter(c=>c.price_data).map(c=>({quantity:1,amount_subtotal:c.price_data!.unit_amount,price:{recurring:null,product:{...c.price_data!.product_data,deleted:false}}})) as unknown as Stripe.LineItem[];
 const session={id:'cs_test_referral',created:1,livemode:false,status:'complete',payment_status:'paid',currency:'usd',client_reference_id:'user_one',metadata:params.metadata,amount_subtotal:totals.memberCents+14900,amount_total:totals.memberCents+8900,total_details:{amount_discount:6000}} as unknown as Stripe.Checkout.Session;
 const order=bagOrderFromSession(session,lines,'user_one')!;assert.ok(order);assert.equal(order.membershipCents,8900);assert.equal(order.cardCents,totals.memberCents);
 assert.equal(paidMembershipCents({...session,total_details:{amount_discount:5000} as Stripe.Checkout.Session.TotalDetails}),null);
 assert.equal(validReferralOffer({...offer,referral_discount_cents:'2000'}),false);assert.throws(()=>referralOfferMetadata('prod_membership',9900));
});
test('zero discount and zero commission are valid tracking-only settings, oversized discounts are rejected',()=>{
 const base={action:'create',name:'Campaign owner',email:'',code:'CAMPAIGN',label:'',commissionCents:0,discountCents:0};assert.equal(affiliateMutation.safeParse(base).success,true);assert.equal(affiliateMutation.safeParse({...base,discountCents:9900}).success,false);
});
test('a discount coupon is one-time, scoped to membership, and idempotently created only when absent',async()=>{
 const offer=referralOfferMetadata('prod_membership',1000),coupon={id:offer.membership_offer,livemode:false,valid:true,duration:'once',amount_off:6000,currency:'usd',applies_to:{products:['prod_membership']},redeem_by:1798779599};
 const calls:unknown[]=[];const stripe={coupons:{retrieve:async()=>{throw {code:'resource_missing'};},create:async(...args:unknown[])=>{calls.push(args);return coupon;}}} as unknown as Stripe;
 assert.deepEqual(await ensureReferralCoupon(stripe,{product:'prod_membership'} as Stripe.Price,1000),offer);
 const [params,options]=calls[0] as [{duration:string;applies_to:{products:string[]};amount_off:number},{idempotencyKey:string}];assert.equal(params.duration,'once');assert.deepEqual(params.applies_to.products,['prod_membership']);assert.equal(params.amount_off,6000);assert.equal(options.idempotencyKey,offer.membership_offer);
 for(const patch of [{duration:'forever'},{livemode:true},{amount_off:1000},{valid:false},{applies_to:{products:['prod_card']}}]){const invalid={coupons:{retrieve:async()=>({...coupon,...patch})}} as unknown as Stripe;await assert.rejects(()=>ensureReferralCoupon(invalid,{product:'prod_membership'} as Stripe.Price,1000));}
 const outage={coupons:{retrieve:async()=>{throw {code:'api_connection_error'};},create:async()=>assert.fail('Must not create a replacement after an uncertain retrieve failure')}} as unknown as Stripe;await assert.rejects(()=>ensureReferralCoupon(outage,{product:'prod_membership'} as Stripe.Price,1000));
});

test('existing combined coupons receive a clear label without changing their discount or scope',async()=>{
 const offer=referralOfferMetadata('prod_membership',1000),updates:unknown[]=[];
 const coupon={id:offer.membership_offer,name:'First-year membership offer',livemode:false,valid:true,duration:'once',amount_off:6000,currency:'usd',applies_to:{products:['prod_membership']},redeem_by:1798779599};
 const stripe={coupons:{retrieve:async()=>coupon,update:async(...args:unknown[])=>{updates.push(args);return coupon;}}} as unknown as Stripe;
 assert.deepEqual(await ensureReferralCoupon(stripe,{product:'prod_membership'} as Stripe.Price,1000),offer);
 assert.deepEqual(updates,[[offer.membership_offer,{name:'First-year offer $50 + Code $10'}]]);
});
