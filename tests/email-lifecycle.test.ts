import {test} from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import {stripeEmailEvent,refundEmailEvent,refundEmailDependencies} from '../lib/email/events';
const invoiceEvent=(type:string,status:string,amount=14900)=>({id:'evt_one',livemode:false,type,data:{object:{id:'in_one',status,amount_paid:status==='paid'?amount:0,amount_remaining:status==='open'?amount:0,billing_reason:'subscription_cycle',parent:{subscription_details:{subscription:'sub_one',metadata:{clerk_user_id:'user_one',membership:'founding-annual'}}}}}} as unknown as Stripe.Event);
test('renewal and failed-invoice events have stable IDs and never become initial welcomes',()=>{
 const renewed=invoiceEvent('invoice.paid','paid');assert.equal(stripeEmailEvent(renewed)?.type,'membership_renewed');assert.equal(stripeEmailEvent(renewed)?.id,'renewal:in_one');assert.deepEqual(stripeEmailEvent(renewed),stripeEmailEvent(renewed));
 assert.equal(stripeEmailEvent(invoiceEvent('invoice.paid','paid',0)),null);
 assert.equal(stripeEmailEvent(invoiceEvent('invoice.payment_failed','open'))?.type,'membership_payment_failed');
 assert.equal(stripeEmailEvent(invoiceEvent('invoice.payment_failed','paid')),null);renewed.livemode=true;assert.equal(stripeEmailEvent(renewed),null);
});
test('refund events resolve the paid checkout and owner; retries share the same notification ID',async()=>{
 let owned=true,paid=true,combined=false,matching=true;const searches:Record<string,unknown>[]=[];
 const deps={stripe:()=>({charges:{retrieve:async()=>({id:'ch_one',paid:true,livemode:false,payment_intent:'pi_one',customer:'cus_one'})},checkout:{sessions:{list:(search:Record<string,unknown>)=>({async *[Symbol.asyncIterator](){searches.push(search);if(combined&&!search.customer)return;yield {id:'cs_one',status:'complete',livemode:false,payment_status:paid?'paid':'unpaid',client_reference_id:'user_one',metadata:{phase:'test',clerk_user_id:'user_one',kind:'bag-order-v2'}};}})}}}),charge:async()=>({id:matching?'ch_one':'ch_other'}),db:()=>async(strings:TemplateStringsArray,...values:unknown[])=>{assert.ok(strings.join('?').includes('user_id='));assert.equal(values[1],'user_one');return owned?[{id:'checkout'}]:[];}} as unknown as typeof refundEmailDependencies;
 const event={type:'refund.created',livemode:false,data:{object:{id:'re_one',charge:'ch_one',status:'succeeded',currency:'usd',amount:1500}}} as unknown as Stripe.Event;
 const notice=await refundEmailEvent(event,deps);assert.equal(notice?.type,'order_refunded');assert.equal(notice?.userId,'user_one');assert.equal(notice?.id,'refund:re_one');event.type='refund.updated';assert.deepEqual(await refundEmailEvent(event,deps),notice);
 combined=true;searches.length=0;assert.equal((await refundEmailEvent(event,deps))?.type,'order_refunded');assert.ok(searches.some(search=>search.customer==='cus_one'));matching=false;assert.equal(await refundEmailEvent(event,deps),null);matching=true;
 owned=false;assert.equal(await refundEmailEvent(event,deps),null);owned=true;paid=false;assert.equal(await refundEmailEvent(event,deps),null);paid=true;
 (event.data.object as Stripe.Refund).status='pending';assert.equal(await refundEmailEvent(event,deps),null);event.livemode=true;assert.equal(await refundEmailEvent(event,deps),null);
});
