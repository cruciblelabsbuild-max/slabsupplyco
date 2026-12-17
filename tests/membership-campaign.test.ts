import {test} from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import {scannerMembershipOffer,membershipPromotion} from '../lib/membership-plan';
import {scannerMembershipQuote,assertCampaignSelection,campaignOfferMetadata,validCampaignOfferMetadata,MembershipOfferError,priorPaidMembershipInvoice} from '../lib/membership-campaign-core';
import {ensureCampaignCoupon,validCampaignCoupon} from '../lib/membership-campaign';
import {paidMembershipCents} from '../lib/membership-offer';
import {bagCheckoutParams} from '../lib/bag-checkout';
import {bagOrderFromSession} from '../lib/member-orders';
import {cardOfferDiscount,type CardOfferQuote} from '../lib/card-offer-core';
import {bagCards,bagTotals} from '../lib/bag';
import {isAffiliateCode} from '../lib/affiliate-input';
import {cardOfferInput} from '../lib/card-offer-core';
const during=Date.parse('2026-12-10T12:00:00Z');

test('SLAB10 quotes the approved first year, preserves renewal, requires exact consent and cannot stack a referral',()=>{
 const quote=scannerMembershipQuote(during);assert.equal(quote.membershipCents,8900);assert.equal(quote.regularCents,14900);assert.equal(quote.codeDiscountCents,1000);assert.equal(quote.foundingDiscountCents,5000);assert.equal(quote.expiresAt,Date.parse('2027-01-01T05:00:00Z'));
 assert.equal(assertCampaignSelection({offerCode:' slab10 ',expectedMembershipCents:8900,membershipTermsVersion:quote.termsVersion},during)?.code,'SLAB10');
 for(const patch of [{expectedMembershipCents:9900},{expectedMembershipCents:undefined},{membershipTermsVersion:'annual-149-first-year-99-2026-v1'},{referralCode:'AFFILIATE'},{offerCode:'OTHER'},{offerCode:123}])assert.throws(()=>assertCampaignSelection({offerCode:'SLAB10',expectedMembershipCents:8900,membershipTermsVersion:quote.termsVersion,...patch},during),MembershipOfferError);
 assert.throws(()=>scannerMembershipQuote(scannerMembershipOffer.endsAt),error=>error instanceof MembershipOfferError&&error.quote.membershipCents===14999&&error.termsVersion==='annual-14999-v1');
 assert.equal(scannerMembershipQuote(scannerMembershipOffer.endsAt-1).membershipCents,8900);
 assert.equal(assertCampaignSelection({},during),null);
});

test('controlled coupon is USD, $60, once, membership-product-only and expires with the intro',async()=>{
 const metadata=campaignOfferMetadata('prod_annual'),coupon={id:metadata.membership_offer,livemode:false,valid:true,duration:'once',amount_off:6000,currency:'usd',applies_to:{products:['prod_annual']},redeem_by:membershipPromotion.endsAt/1000-1} as Stripe.Coupon;
 assert.equal(validCampaignCoupon(coupon,'prod_annual',false),true);
 for(const patch of [{duration:'forever'},{amount_off:5000},{currency:'eur'},{livemode:true},{valid:false},{applies_to:{products:['prod_cards']}},{applies_to:{products:['prod_annual','prod_cards']}},{redeem_by:1}])assert.equal(validCampaignCoupon({...coupon,...patch} as Stripe.Coupon,'prod_annual',false),false);
 const calls:Record<string,unknown>[]=[];
 const stripe={coupons:{retrieve:async()=>{throw Object.assign(Error('missing'),{code:'resource_missing'});},create:async(input:Record<string,unknown>,options:Record<string,unknown>)=>{calls.push({input,options});return coupon;}}} as unknown as Stripe;
 const offer=await ensureCampaignCoupon(stripe,{product:'prod_annual'} as Stripe.Price,false,during);assert.equal(offer.membership_campaign_code,'SLAB10');
 const create=calls[0].input as Record<string,unknown>;assert.equal(create.amount_off,6000);assert.equal(create.duration,'once');assert.deepEqual(create.applies_to,{products:['prod_annual']});assert.equal((calls[0].options as Record<string,unknown>).idempotencyKey,metadata.membership_offer);
});

test('membership and card prices reconcile separately, including the first-invoice campaign snapshot',()=>{
 const metadata=campaignOfferMetadata('prod_annual'),slugs=[bagCards[0].slug],totals=bagTotals(slugs);
 const params=bagCheckoutParams({slugs,membership:true,priceId:'price_annual',origin:'https://www.slabsupply.co',userId:'user_one',customerId:'cus_one',reservationId:'fixture',expiresAt:2000000000,membershipOffer:metadata});
 assert.equal(params.line_items?.[0].price,'price_annual');assert.deepEqual(params.discounts,[{coupon:metadata.membership_offer}]);assert.equal(params.line_items?.[1].price_data?.unit_amount,totals.memberCents);assert.equal(params.subscription_data?.metadata?.initial_membership_cents,'8900');assert.equal(params.subscription_data?.metadata?.referral_code,undefined);assert.ok(params.cancel_url?.endsWith('&offer=SLAB10'));
 const lines=params.line_items!.filter(item=>item.price_data).map(item=>({quantity:1,amount_subtotal:item.price_data!.unit_amount,price:{recurring:null,product:{...item.price_data!.product_data,deleted:false}}})) as unknown as Stripe.LineItem[];
 const session={id:'cs_test_campaign',created:1,livemode:false,status:'complete',payment_status:'paid',currency:'usd',client_reference_id:'user_one',metadata:params.metadata,amount_subtotal:totals.memberCents+14900,amount_total:totals.memberCents+8900,total_details:{amount_discount:6000}} as unknown as Stripe.Checkout.Session;
 const order=bagOrderFromSession(session,lines,'user_one');assert.ok(order);assert.equal(order.membershipCents,8900);assert.equal(order.cardCents,totals.memberCents);assert.equal(order.totalCents,totals.memberCents+8900);
 assert.equal(paidMembershipCents({...session,total_details:{amount_discount:5000} as Stripe.Checkout.Session.TotalDetails}),null);
 assert.equal(paidMembershipCents({...session,metadata:{...session.metadata,referral_code:'AFFILIATE'}}),null);assert.equal(validCampaignOfferMetadata({...metadata,membership_campaign_extra_cents:'2000'}),false);
 assert.equal(isAffiliateCode('SLAB10'),false);assert.throws(()=>cardOfferInput({code:'SLAB10'}));
});

test('paid history remains ineligible after cancellation or refund and does not count unpaid, free, card-only, or other account invoices',()=>{
 const invoice={livemode:false,status:'paid',amount_paid:8900,currency:'usd',billing_reason:'subscription_create',parent:{subscription_details:{metadata:{membership:'founding-annual',clerk_user_id:'user_one',initial_membership_cents:'8900'}}}};
 assert.equal(priorPaidMembershipInvoice(invoice,'user_one',false),true);
 for(const patch of [{status:'open'},{amount_paid:0},{livemode:true},{currency:'eur'},{parent:{subscription_details:{metadata:{membership:'cards',clerk_user_id:'user_one'}}}},{parent:{subscription_details:{metadata:{membership:'founding-annual',clerk_user_id:'other'}}}},{parent:{subscription_details:{metadata:{membership:'founding-annual',clerk_user_id:'user_one',initial_membership_cents:'0'}}}}])assert.equal(priorPaidMembershipInvoice({...invoice,...patch} as Parameters<typeof priorPaidMembershipInvoice>[0],'user_one',false),false);
 assert.equal(priorPaidMembershipInvoice({...invoice,billing_reason:'subscription_cycle',parent:{subscription_details:{metadata:{membership:'founding-annual',clerk_user_id:'user_one',initial_membership_cents:'0'}}}},'user_one',false),true);
});


test('FIRSTCARD and SLAB10 apply to independent lines, preserve renewal, and record the exact discounted card charge',()=>{
 const slugs=[bagCards[0].slug],totals=bagTotals(slugs),discountCents=cardOfferDiscount(totals.memberCents,{percentBps:1000,capCents:2000});
 const cardOffer:CardOfferQuote={kind:'cards',code:'FIRSTCARD',discountCents,subtotalCents:totals.memberCents,totalCents:totals.memberCents-discountCents,percentBps:1000,capCents:2000,revision:1,firstOrderOnly:true};
 const params=bagCheckoutParams({slugs,membership:true,priceId:'price_annual',origin:'https://www.slabsupply.co',userId:'user_one',customerId:'cus_one',reservationId:'fixture',expiresAt:2000000000,membershipOffer:campaignOfferMetadata('prod_annual'),cardOffer});
 assert.deepEqual(params.discounts,[{coupon:campaignOfferMetadata('prod_annual').membership_offer}]);assert.equal(params.line_items![0].price,'price_annual');assert.equal(params.line_items![1].price_data?.unit_amount,cardOffer.totalCents);
 assert.equal(params.metadata?.card_offer_code,'FIRSTCARD');assert.equal(params.metadata?.card_discount_cents,String(discountCents));assert.equal(params.metadata?.membership_campaign_code,'SLAB10');assert.equal(params.metadata?.membership_discount_cents,'6000');assert.equal(params.metadata?.referral_code,undefined);assert.equal(params.subscription_data?.metadata?.initial_membership_cents,'8900');
 const lines=params.line_items!.filter(item=>item.price_data).map(item=>({quantity:1,amount_subtotal:item.price_data!.unit_amount,price:{recurring:null,product:{...item.price_data!.product_data,deleted:false}}})) as unknown as Stripe.LineItem[];
 const session={id:'cs_test_dual',created:1,livemode:false,status:'complete',payment_status:'paid',currency:'usd',client_reference_id:'user_one',metadata:params.metadata,amount_subtotal:14900+cardOffer.totalCents,amount_total:8900+cardOffer.totalCents,total_details:{amount_discount:6000}} as unknown as Stripe.Checkout.Session;
 const order=bagOrderFromSession(session,lines,'user_one');assert.ok(order);assert.equal(order.membershipCents,8900);assert.equal(order.cardCents,cardOffer.totalCents);assert.equal(order.totalCents,8900+cardOffer.totalCents);assert.equal(order.items[0].cardCents,cardOffer.totalCents);
 assert.equal(paidMembershipCents({...session,total_details:{amount_discount:6000+discountCents} as Stripe.Checkout.Session.TotalDetails}),null);
 assert.throws(()=>bagCheckoutParams({slugs,membership:true,priceId:'price_annual',origin:'https://www.slabsupply.co',userId:'user_one',customerId:'cus_one',reservationId:'fixture',expiresAt:2000000000,membershipOffer:campaignOfferMetadata('prod_annual'),cardOffer:{...cardOffer,totalCents:cardOffer.totalCents+1}}),/Card offer changed/);
});
