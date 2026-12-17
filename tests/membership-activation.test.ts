import {test} from 'node:test';import assert from 'node:assert/strict';import type Stripe from 'stripe';import {verifiedActivation} from '../lib/membership-activation';
const legacyPrice=process.env.STRIPE_ANNUAL_PRICE_ID||'price_activation';process.env.STRIPE_ANNUAL_PRICE_ID=legacyPrice;
const session={mode:'subscription',metadata:{membership:'founding-annual',phase:'test',clerk_user_id:'user_owner'},client_reference_id:'user_owner',livemode:false,status:'complete',payment_status:'paid',subscription:{status:'active',livemode:false,metadata:{clerk_user_id:'user_owner',membership:'founding-annual'},items:{data:[{quantity:1,current_period_start:100,current_period_end:200,price:{id:legacyPrice,livemode:false,currency:'usd',unit_amount:14900,type:'recurring',product:process.env.STRIPE_ANNUAL_PRODUCT_ID||'prod_activation',recurring:{interval:'year',interval_count:1,usage_type:'licensed'}}}]}}} as unknown as Stripe.Checkout.Session;
test('activation requires verified payment, active subscription and both ownership records',()=>{assert.equal(verifiedActivation(session,'user_owner'),true);for(const patch of [{payment_status:'unpaid'},{status:'open'},{livemode:true},{subscription:'sub_unexpanded'},{client_reference_id:'user_other'},{subscription:{status:'incomplete',metadata:{clerk_user_id:'user_owner',membership:'founding-annual'}}}])assert.equal(verifiedActivation({...session,...patch} as Stripe.Checkout.Session,'user_owner'),false);assert.equal(verifiedActivation(session,'user_other'),false);});

import {paidActivationName} from '../lib/activation-name';
test('first paid membership transition takes its name from Stripe checkout billing details',()=>{
 const paid={...session,customer_details:{name:'  Jamie   Rivera  '}} as Stripe.Checkout.Session;
 assert.equal(paidActivationName(paid,'user_owner'),'Jamie');
 for(const patch of [{payment_status:'unpaid'},{status:'open'},{livemode:true},{client_reference_id:'user_other'},{subscription:{status:'active',metadata:{clerk_user_id:'user_other',membership:'founding-annual'}}}])assert.equal(paidActivationName({...paid,...patch} as Stripe.Checkout.Session,'user_owner'),null);
 assert.equal(paidActivationName(paid,'user_other'),null);
 assert.equal(paidActivationName({...paid,customer_details:{name:'  '}} as Stripe.Checkout.Session,'user_owner'),null);
 assert.equal(paidActivationName({...paid,customer_details:{name:'Bad\u0000Name'}} as Stripe.Checkout.Session,'user_owner'),null);
});
