import {test} from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import {refundConflictingCards} from '../lib/checkout-conflict';
const session={id:'cs_test_conflict',livemode:false,payment_status:'paid',status:'complete',currency:'usd',payment_intent:'pi_test'} as Stripe.Checkout.Session;
function fixture(existing=false){
 let created=0;const calls:unknown[]=[];
 const refund={id:'re_test',status:'succeeded',charge:'ch_test',amount:10000,metadata:{ssc_checkout_conflict:'checkout-test'}};
 const stripe={paymentIntents:{retrieve:async()=>({latest_charge:{id:'ch_test',livemode:false,currency:'usd',amount:19900,amount_refunded:existing?10000:0}})},refunds:{list:()=>({async *[Symbol.asyncIterator](){if(existing)yield refund;}}),retrieve:async()=>refund,create:async(...args:unknown[])=>{created++;calls.push(...args);return refund;}}} as unknown as Stripe;
 return {stripe,calls,created:()=>created};
}
test('stock conflict refunds only the card portion, preserving membership, with a stable retry key',async()=>{
 const f=fixture();assert.deepEqual(await refundConflictingCards(f.stripe,session,'checkout-test',10000),{id:'re_test',status:'succeeded'});
 assert.equal(f.created(),1);assert.deepEqual(f.calls,[{charge:'ch_test',amount:10000,metadata:{ssc_checkout_conflict:'checkout-test',session_id:session.id}},{idempotencyKey:'stock-conflict-checkout-test'}]);
});
test('lost responses and saved refund IDs recover the existing refund instead of creating another',async()=>{
 for(const saved of [null,'re_test']){const f=fixture(true);await refundConflictingCards(f.stripe,session,'checkout-test',10000,saved);assert.equal(f.created(),0);}
});
test('unpaid, live, mismatched, and invalid amounts never initiate refunds',async()=>{
 for(const s of [{...session,livemode:true},{...session,payment_status:'unpaid'},{...session,currency:'eur'}]){const f=fixture();await assert.rejects(refundConflictingCards(f.stripe,s as Stripe.Checkout.Session,'checkout-test',10000));assert.equal(f.created(),0);}
 const f=fixture();await assert.rejects(refundConflictingCards(f.stripe,session,'checkout-test',0));await assert.rejects(refundConflictingCards(f.stripe,session,'checkout-test',20000));assert.equal(f.created(),0);
 const different=fixture(true);await assert.rejects(refundConflictingCards(different.stripe,session,'other-checkout',10000,'re_test'));assert.equal(different.created(),0);
});
