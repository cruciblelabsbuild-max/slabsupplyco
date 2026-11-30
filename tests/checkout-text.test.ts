import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validCheckoutText} from '../lib/checkout-text';
import {bagCheckoutParams} from '../lib/bag-checkout';
import {bagCards} from '../lib/bag';
import {createCardCheckout} from '../lib/card-checkout';
import {defaultCardPrices} from '../lib/card-pricing';
import type Stripe from 'stripe';
test('live member purchases omit empty Stripe messages without adding a subscription',async()=>{
 const prior=process.env.STRIPE_MODE;process.env.STRIPE_MODE='live';
 try{
  const input={membership:false,priceId:'price_annual',origin:'https://www.slabsupply.co',userId:'user_fixture',customerId:'cus_fixture'};
  const bag=bagCheckoutParams({...input,slugs:[bagCards[0].slug],reservationId:'fixture',expiresAt:1900000000});
  assert.equal(bag.custom_text,undefined);assert.equal(bag.mode,'payment');assert.equal(bag.metadata?.membership_cents,'0');
  const stripe={checkout:{sessions:{create:async(params:Stripe.Checkout.SessionCreateParams)=>{assert.equal(params.custom_text,undefined);return {livemode:true,url:'https://checkout.stripe.com/c/pay/example'};}}}} as unknown as Stripe;
  await createCardCheckout(stripe,{...input,slug:bagCards[0].slug,key:'fixture'},defaultCardPrices());
 }finally{if(prior===undefined)delete process.env.STRIPE_MODE;else process.env.STRIPE_MODE=prior;}
});
test('queued blank messages are repaired without mutating payment details or dropping other text',()=>{
 const payload:Stripe.Checkout.SessionCreateParams={mode:'payment',customer:'cus_fixture',metadata:{reservation_id:'original'},custom_text:{submit:{message:''},shipping_address:{message:'Ship carefully.'}}};
 const fixed=validCheckoutText(payload);
 assert.equal(fixed.custom_text&&typeof fixed.custom_text==='object'?fixed.custom_text.submit:undefined,undefined);
 assert.deepEqual(fixed.custom_text,{shipping_address:{message:'Ship carefully.'}});
 assert.equal(fixed.metadata,payload.metadata);assert.equal(payload.custom_text?.submit&&typeof payload.custom_text.submit==='object'?payload.custom_text.submit.message:null,'');
 const valid={...payload,custom_text:{submit:{message:'Annual renewal terms'}}};assert.equal(validCheckoutText(valid),valid);
});
