import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import {bagCheckoutParams} from '../lib/bag-checkout';
import {bagCards,bagTotals} from '../lib/bag';
import {membershipPlanQuote,membershipPromotion,monthlyMembershipPromotion,membershipOfferMetadata} from '../lib/membership-plan';
import {validMonthlyMembershipCoupon,verifyMembershipOffer,paidMembershipCents} from '../lib/membership-offer';
import {referralOfferMetadata,validReferralOffer} from '../lib/referral-offer';
import {priorPaidMembershipInvoice,assertCampaignSelection,MembershipOfferError} from '../lib/membership-campaign-core';
import {cardOfferDiscount,type CardOfferQuote} from '../lib/card-offer-core';
import {reusableIncompleteMembership,retireUnpaidMembershipSubscription} from '../lib/membership-checkout-reuse';
import type {InventoryCheckout} from '../lib/inventory-db';

const before=Date.parse('2026-12-20T12:00:00Z');
mock.timers.enable({apis:['Date'],now:before});
const base={slugs:[],membership:true,priceId:'price_monthly',origin:'https://www.slabsupply.co',userId:'user_one',customerId:'cus_one',reservationId:'checkout-one',expiresAt:1900000000,plan:'monthly' as const};
const monthlyCoupon={id:monthlyMembershipPromotion.couponId,livemode:false,valid:true,duration:'once',amount_off:400,currency:'usd',applies_to:{products:['prod_monthly']},redeem_by:monthlyMembershipPromotion.endsAt/1000-1} as Stripe.Coupon;

test('monthly uses one recurring1999 line and a scoped first-month400 coupon, preserving card-only payment',()=>{
 const slugs=[bagCards[0].slug],totals=bagTotals(slugs),params=bagCheckoutParams({...base,slugs});
 assert.equal(params.mode,'subscription');assert.equal(params.line_items?.length,2);assert.deepEqual(params.line_items?.[0],{price:'price_monthly',quantity:1});
 assert.deepEqual(params.discounts,[{coupon:monthlyMembershipPromotion.couponId}]);
 assert.equal(params.metadata?.membership,'monthly');assert.equal(params.metadata?.membership_plan,'monthly');assert.equal(params.metadata?.membership_cents,'1999');assert.equal(params.metadata?.membership_discount_cents,'400');
 assert.equal(params.subscription_data?.metadata?.initial_membership_cents,'1599');assert.equal(params.subscription_data?.metadata?.membership_interval,'month');
 assert.equal(params.line_items?.[1].price_data?.unit_amount,totals.memberCents);assert.equal(params.line_items?.[1].price_data?.recurring,undefined);
 assert.match(params.cancel_url||'',/plan=monthly/);assert.match((params.custom_text?.submit as {message?:string})?.message||'',/15\.99 for the first month, then \$19\.99\/month/);
 const cardOnly=bagCheckoutParams({...base,slugs,membership:false});assert.equal(cardOnly.mode,'payment');assert.equal(cardOnly.subscription_data,undefined);assert.equal(cardOnly.discounts,undefined);
});

test('FIRSTCARD remains card-only while the monthly intro discount applies independently',()=>{
 const slugs=[bagCards[0].slug],totals=bagTotals(slugs),discountCents=cardOfferDiscount(totals.memberCents,{percentBps:1000,capCents:2000});
 const cardOffer:CardOfferQuote={kind:'cards',code:'FIRSTCARD',discountCents,subtotalCents:totals.memberCents,totalCents:totals.memberCents-discountCents,percentBps:1000,capCents:2000,revision:1,firstOrderOnly:true};
 const params=bagCheckoutParams({...base,slugs,cardOffer});
 assert.equal(params.line_items?.[0].price,'price_monthly');assert.equal(params.metadata?.membership_cents,'1999');assert.equal(params.metadata?.membership_discount_cents,'400');assert.equal(params.metadata?.card_cents,String(totals.memberCents-discountCents));
 assert.equal(params.line_items?.[1].price_data?.unit_amount,totals.memberCents-discountCents);
 assert.throws(()=>bagCheckoutParams({...base,membershipOffer:referralOfferMetadata('prod_annual',1000)}),/Annual/);
 assert.throws(()=>assertCampaignSelection({plan:'monthly',offerCode:'SLAB10',expectedMembershipCents:8900,membershipTermsVersion:'annual-149-first-year-89-slab10-2026-v1'}),/Annual/);
});

test('monthly first-month coupon rejects wrong mode, amount, currency, duration, product or expiry',async()=>{
 assert.equal(validMonthlyMembershipCoupon(monthlyCoupon,'prod_monthly',false),true);
 const stripe={coupons:{retrieve:async()=>monthlyCoupon}} as unknown as Stripe;
 await verifyMembershipOffer(stripe,{product:'prod_monthly'} as Stripe.Price,'monthly');
 for(const patch of [{livemode:true},{amount_off:399},{currency:'eur'},{duration:'forever'},{valid:false},{applies_to:{products:['prod_annual']}},{applies_to:{products:['prod_monthly','prod_annual']}},{redeem_by:1}]){
  const coupon={...monthlyCoupon,...patch} as Stripe.Coupon;
  assert.equal(validMonthlyMembershipCoupon(coupon,'prod_monthly',false),false);
  await assert.rejects(()=>verifyMembershipOffer({coupons:{retrieve:async()=>coupon}} as unknown as Stripe,{product:'prod_monthly'} as Stripe.Price,'monthly'));
 }
});

test('paid amounts validate monthly first invoice while historical annual offers stay valid',()=>{
 const metadata=membershipOfferMetadata('monthly',before),total_details={amount_discount:400} as Stripe.Checkout.Session.TotalDetails;
 assert.equal(paidMembershipCents({metadata,total_details}),1599);
 for(const patch of [{membership_plan:'annual'},{membership_cents:'14900'},{membership_discount_cents:'5000'}] as Record<string,string>[])assert.equal(paidMembershipCents({metadata:{...metadata,...patch},total_details}),null);
 assert.equal(paidMembershipCents({metadata,total_details:{amount_discount:0} as Stripe.Checkout.Session.TotalDetails}),null);
 assert.equal(paidMembershipCents({metadata:membershipOfferMetadata('annual',before),total_details:{amount_discount:5000} as Stripe.Checkout.Session.TotalDetails}),9900);
 const standard=referralOfferMetadata('prod_annual',1000,0,14999);assert.equal(validReferralOffer(standard),true);assert.equal(paidMembershipCents({metadata:standard,total_details:{amount_discount:1000} as Stripe.Checkout.Session.TotalDetails}),13999);
});

test('offer expiry moves new annual subscriptions to14999 and monthly to1999 without coupons',()=>{
 mock.timers.setTime(membershipPromotion.endsAt);
 try{
  const monthly=bagCheckoutParams(base),annual=bagCheckoutParams({...base,plan:'annual',priceId:'price_standard_annual'});
  assert.equal(monthly.discounts,undefined);assert.equal(monthly.subscription_data?.metadata?.initial_membership_cents,'1999');
  assert.equal(annual.discounts,undefined);assert.equal(annual.metadata?.membership,'annual');assert.equal(annual.subscription_data?.metadata?.initial_membership_cents,'14999');
  assert.equal(membershipPlanQuote('annual').recurringCents,14999);
 }finally{mock.timers.setTime(before);}
 const error=new MembershipOfferError('Review monthly.',before,'monthly');assert.equal(error.quote.plan,'monthly');assert.equal(error.quote.membershipCents,1599);
});

test('a previous paid monthly invoice makes first-paid annual campaign eligibility false',()=>{
 const invoice={livemode:false,status:'paid',amount_paid:1599,currency:'usd',billing_reason:'subscription_create',parent:{subscription_details:{metadata:{membership:'monthly',membership_plan:'monthly',clerk_user_id:'user_one',initial_membership_cents:'1599'}}}};
 assert.equal(priorPaidMembershipInvoice(invoice,'user_one',false),true);
 assert.equal(priorPaidMembershipInvoice({...invoice,parent:{subscription_details:{metadata:{...invoice.parent.subscription_details.metadata,initial_membership_cents:'0'}}}},'user_one',false),false);
});

const reuseMetadata={...membershipOfferMetadata('monthly',before),membership:'monthly',membership_price:'price_monthly',phase:'test',clerk_user_id:'user_one',reservation_id:'checkout-one',card_cents:'1000',credit_cents:'0'};
const checkout={id:'checkout-one',user_id:'user_one',cart_hash:'same',session_id:'cs_test_one',status:'open',payload:{customer:'cus_one',metadata:reuseMetadata}} as unknown as InventoryCheckout;
const subscription={id:'sub_one',status:'incomplete',livemode:false,customer:'cus_one',latest_invoice:'in_one',metadata:reuseMetadata,items:{data:[{quantity:1,price:{id:'price_monthly',unit_amount:1999,recurring:{interval:'month',interval_count:1}}}]}} as unknown as Stripe.Subscription;
const session={id:'cs_test_one',livemode:false,mode:'subscription',status:'open',payment_status:'unpaid',customer:'cus_one',client_reference_id:'user_one',metadata:reuseMetadata,subscription:'sub_one',amount_subtotal:2999,total_details:{amount_discount:400}} as unknown as Stripe.Checkout.Session;
const reuse={checkout,session,subscriptions:[subscription],userId:'user_one',customerId:'cus_one',hash:'same',priceId:'price_monthly',phase:'test' as const,plan:'monthly' as const,recurringCents:1999,termsVersion:membershipPlanQuote('monthly',before).termsVersion};

test('failed monthly payment resumes only its exact still-open quote and interval',()=>{
 assert.equal(reusableIncompleteMembership(reuse),true);
 for(const patch of [{plan:'annual' as const},{hash:'other'},{priceId:'other'},{recurringCents:1599},{termsVersion:'old'},{phase:'live' as const},{session:{...session,status:'expired'} as Stripe.Checkout.Session},{session:{...session,total_details:{amount_discount:0}} as Stripe.Checkout.Session},{subscriptions:[{...subscription,status:'active'} as Stripe.Subscription]}])assert.equal(reusableIncompleteMembership({...reuse,...patch}),false);
});

function retireFixture(patch:{invoicePaid?:boolean;intentStatus?:string;currentStatus?:string}={}){
 const calls:string[]=[],invoice={id:'in_one',livemode:false,customer:'cus_one',currency:'usd',status:patch.invoicePaid?'paid':'open',amount_paid:patch.invoicePaid?1599:0};
 const stripe={invoices:{retrieve:async()=>invoice},invoicePayments:{list:async()=>({has_more:false,data:[{status:'open',amount_paid:0,payment:{type:'payment_intent',payment_intent:'pi_one'}}]})},paymentIntents:{retrieve:async()=>({id:'pi_one',livemode:false,customer:'cus_one',status:patch.intentStatus||'requires_payment_method'}),cancel:async()=>{calls.push('cancel-intent');return {status:'canceled'};}},subscriptions:{retrieve:async()=>({...subscription,status:patch.currentStatus||'incomplete'}),cancel:async()=>{calls.push('cancel-subscription');return {...subscription,status:'canceled'};}}} as unknown as Stripe;
 return {stripe,calls,input:{checkout,session:{...session,status:'expired'} as Stripe.Checkout.Session,subscription,userId:'user_one',customerId:'cus_one',phase:'test' as const}};
}

test('plan replacement retires only an expired, unpaid checkout and cancels its payment attempt before its incomplete subscription',async()=>{
 const good=retireFixture();await retireUnpaidMembershipSubscription(good.stripe,good.input);assert.deepEqual(good.calls,['cancel-intent','cancel-subscription']);
 for(const patch of [{invoicePaid:true},{intentStatus:'succeeded'},{intentStatus:'processing'},{currentStatus:'active'}]){const fixture=retireFixture(patch);await assert.rejects(()=>retireUnpaidMembershipSubscription(fixture.stripe,fixture.input));assert.equal(fixture.calls.includes('cancel-subscription'),false);}
 const open=retireFixture();await assert.rejects(()=>retireUnpaidMembershipSubscription(open.stripe,{...open.input,session}));assert.deepEqual(open.calls,[]);
 const foreign=retireFixture();await assert.rejects(()=>retireUnpaidMembershipSubscription(foreign.stripe,{...foreign.input,userId:'user_other'}));assert.deepEqual(foreign.calls,[]);
});
