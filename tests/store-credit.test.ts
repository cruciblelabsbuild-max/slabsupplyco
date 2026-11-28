import {test} from 'node:test';
import assert from 'node:assert/strict';
import {creditPayment,allocateCredit} from '../lib/store-credit';
import {stripeMode,stripeSecret,matchesStripeMode,validStripeSessionId,stripeCustomerField} from '../lib/stripe-mode';
import {bagCheckoutParams} from '../lib/bag-checkout';
import {bagOrderFromSession} from '../lib/member-orders';
import {memberSelection} from '../lib/member-selection';
import type Stripe from 'stripe';
test('credit covers full purchases or reduces a card charge without negative balances or tiny Stripe charges',()=>{
 assert.deepEqual(creditPayment(10000,12000),{creditCents:10000,cashCents:0});assert.deepEqual(creditPayment(10000,3000),{creditCents:3000,cashCents:7000});assert.deepEqual(creditPayment(10000,3000,false),{creditCents:0,cashCents:10000});assert.deepEqual(creditPayment(10000,9980),{creditCents:9950,cashCents:50});assert.throws(()=>creditPayment(10000,-1));
 const lines=allocateCredit([{slug:'a',member:25},{slug:'b',member:100}],3000);assert.deepEqual(lines.map(l=>[l.grossCents,l.creditCents,l.cashCents]),[[2500,2500,0],[10000,500,9500]]);assert.throws(()=>allocateCredit([{slug:'a',member:10}],1100));
});
test('billing mode selects separate keys, customers and session identities; previews reject live mode',()=>{
 assert.equal(stripeMode({}),'test');assert.throws(()=>stripeMode({STRIPE_MODE:'live',VERCEL_ENV:'preview'}));assert.throws(()=>stripeSecret({STRIPE_MODE:'live',STRIPE_SECRET_KEY:'sk_test_fixture'}));assert.equal(stripeSecret({STRIPE_MODE:'live',STRIPE_LIVE_SECRET_KEY:'rk_live_fixture'}),'rk_live_fixture');assert.equal(stripeCustomerField(),'stripeTestCustomerId');assert.equal(matchesStripeMode({livemode:true}),false);assert.equal(validStripeSessionId('cs_live_1234567890123'),false);
});
test('part-credit checkout preserves gross card values and declares the exact credit allocation',()=>{
 const card=memberSelection[0],params=bagCheckoutParams({slugs:[card.slug],membership:false,creditCents:3000,priceId:'price_one',origin:'https://www.slabsupply.co',userId:'user_one',customerId:'cus_one',reservationId:'11111111-1111-4111-a111-111111111111',expiresAt:2000000000});
 const line=params.line_items![0],product=line.price_data!.product_data!;assert.equal(line.price_data?.unit_amount,Math.round(card.member*100)-3000);assert.equal(product.metadata?.credit_cents,'3000');assert.equal(params.metadata?.credit_cents,'3000');
 const session={id:'cs_test_fixture',created:1,livemode:false,status:'complete',payment_status:'paid',currency:'usd',client_reference_id:'user_one',amount_subtotal:Math.round(card.member*100)-3000,amount_total:Math.round(card.member*100)-3000,metadata:params.metadata} as unknown as Stripe.Checkout.Session;
 const lines=[{quantity:1,amount_subtotal:line.price_data!.unit_amount,price:{product:{name:product.name,metadata:product.metadata}}}] as unknown as Stripe.LineItem[];
 const order=bagOrderFromSession(session,lines,'user_one');assert.equal(order?.creditUsedCents,3000);assert.equal(order?.cardCents,Math.round(card.member*100));assert.equal(order?.totalCents,Math.round(card.member*100)-3000);assert.equal(bagOrderFromSession({...session,metadata:{...session.metadata,credit_cents:'4000'}},lines,'user_one'),null);
});
