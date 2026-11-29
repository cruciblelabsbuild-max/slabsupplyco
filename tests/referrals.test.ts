import {test} from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import {referralOfferMetadata} from '../lib/referral-offer';
import {awardReferral} from '../lib/referrals';
function source(patch:{invoice?:Record<string,unknown>;sub?:Record<string,unknown>;customer?:Record<string,unknown>;charge?:Record<string,unknown>}={}){
 const invoice={id:'in_paid',livemode:false,status:'paid',amount_paid:9900,billing_reason:'subscription_create',currency:'usd',customer:'cus_owner',created:10,parent:{subscription_details:{subscription:'sub_owner'}},...patch.invoice};
 const sub={id:'sub_owner',livemode:false,status:'active',customer:'cus_owner',metadata:{phase:'test',membership:'founding-annual',clerk_user_id:'user_invited',referral_code:'SLAB-123456ABCDEF',initial_membership_cents:'9900'},items:{data:[{price:{id:process.env.STRIPE_ANNUAL_PRICE_ID||'',unit_amount:14900,recurring:{interval:'year'}}}]},...patch.sub};
 const customer={id:'cus_owner',livemode:false,metadata:{clerk_user_id:'user_invited'},...patch.customer};
 const charge={id:'ch_paid',livemode:false,customer:'cus_owner',paid:true,disputed:false,amount_refunded:0,...patch.charge};
 const stripe={invoices:{retrieve:async()=>invoice,list:()=>({async *[Symbol.asyncIterator](){yield invoice;}})},subscriptions:{retrieve:async()=>sub},customers:{retrieve:async()=>customer},invoicePayments:{list:async()=>({data:[{payment:{type:'payment_intent',payment_intent:{id:'pi_paid'}}}]})},paymentIntents:{retrieve:async(id:string,params:{expand:string[]})=>{assert.equal(id,'pi_paid');assert.deepEqual(params.expand,['latest_charge']);return {latest_charge:charge};}}} as unknown as Stripe;
 return stripe;
}
test('a paid first membership resolves the actual charge and awards the attributed referral',async()=>{
 const saved:unknown[]=[];await awardReferral('in_paid',source(),async row=>{saved.push(row);});assert.deepEqual(saved,[{invitee:'user_invited',code:'SLAB-123456ABCDEF',invoiceId:'in_paid',subscriptionId:'sub_owner',chargeId:'ch_paid',paidCents:9900,membershipCents:9900}]);
});
test('unpaid, renewal, wrong-owner, wrong-environment, refunded and disputed payments never award referral credit',async()=>{
 const patches=[{invoice:{status:'open'}},{invoice:{billing_reason:'subscription_cycle'}},{invoice:{livemode:true}},{invoice:{amount_paid:1}},{sub:{status:'incomplete'}},{customer:{metadata:{clerk_user_id:'user_other'}}},{charge:{customer:'cus_other'}},{charge:{paid:false}},{charge:{disputed:true}},{charge:{amount_refunded:9900}}];
 for(const patch of patches)await awardReferral('in_paid',source(patch),async()=>{assert.fail('Unqualified referral was awarded');});
});

test('affiliate attribution uses the same verified first-payment checks as member rewards',async()=>{
 const stripe=source();const sub=await stripe.subscriptions.retrieve('sub_owner');sub.metadata.referral_code='JAMIE-2026';stripe.subscriptions.retrieve=async()=>sub as never;
 const saved:unknown[]=[];await awardReferral('in_paid',stripe,async row=>{saved.push(row);});assert.equal(saved.length,1);assert.equal((saved[0] as {code:string}).code,'JAMIE-2026');
 for(const patch of [{invoice:{billing_reason:'subscription_cycle'}},{invoice:{status:'open'}},{charge:{disputed:true}},{charge:{amount_refunded:9900}}]){const invalid=source(patch),s=await invalid.subscriptions.retrieve('sub_owner');s.metadata.referral_code='JAMIE-2026';invalid.subscriptions.retrieve=async()=>s as never;await awardReferral('in_paid',invalid,async()=>assert.fail('Unqualified commission'));}
});

test('discounted affiliate memberships earn the configured commission based on the actual reduced fee',async()=>{
 const stripe=source({invoice:{amount_paid:8900}}),sub=await stripe.subscriptions.retrieve('sub_owner');sub.metadata={...sub.metadata,...referralOfferMetadata('prod_membership',1000),referral_code:'JAMIE',initial_membership_cents:'8900'};stripe.subscriptions.retrieve=async()=>sub as never;const saved:{membershipCents:number}[]=[];await awardReferral('in_paid',stripe,async row=>{saved.push(row);});assert.equal(saved[0]?.membershipCents,8900);
 sub.metadata.initial_membership_cents='8800';await awardReferral('in_paid',stripe,async()=>assert.fail('Mismatched discount metadata accepted'));
});
