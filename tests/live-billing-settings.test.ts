import test from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import {verifyMembershipOffer} from '../lib/membership-offer';
import {offerCoupon} from './fixtures/membership-offer';
import {billingPortalConfiguration} from '../lib/member-payment';
const price={product:'prod_annual'} as Stripe.Price;
test('the first-year coupon accepts the exact promotion boundary and rejects a longer discount window',async()=>{
 for(const offset of [0,1])await verifyMembershipOffer({coupons:{retrieve:async()=>({...offerCoupon,redeem_by:offerCoupon.redeem_by+offset})}} as unknown as Stripe,price);
 await assert.rejects(()=>verifyMembershipOffer({coupons:{retrieve:async()=>({...offerCoupon,redeem_by:offerCoupon.redeem_by+2})}} as unknown as Stripe,price));
});
test('live payment settings use only the approved live portal with end-of-period cancellation',async()=>{
 const previous={mode:process.env.STRIPE_MODE,id:process.env.STRIPE_LIVE_PORTAL_CONFIGURATION_ID};
 try{
  process.env.STRIPE_MODE='live';process.env.STRIPE_LIVE_PORTAL_CONFIGURATION_ID='bpc_live_approved';
  const config={id:'bpc_live_approved',active:true,livemode:true,features:{payment_method_update:{enabled:true},subscription_cancel:{enabled:true,mode:'at_period_end'},subscription_update:{enabled:false}}};
  const stripe=(value:unknown)=>({billingPortal:{configurations:{retrieve:async(id:string)=>{assert.equal(id,config.id);return value;},list:async()=>{throw Error('Must not choose another portal');}}}}) as unknown as Stripe;
  assert.equal((await billingPortalConfiguration(stripe(config))).id,config.id);
  await assert.rejects(()=>billingPortalConfiguration(stripe({...config,livemode:false})));
  await assert.rejects(()=>billingPortalConfiguration(stripe({...config,features:{...config.features,subscription_cancel:{enabled:true,mode:'immediately'}}})));
  await assert.rejects(()=>billingPortalConfiguration(stripe({...config,features:{...config.features,subscription_update:{enabled:true}}})));
  delete process.env.STRIPE_LIVE_PORTAL_CONFIGURATION_ID;
  await assert.rejects(()=>billingPortalConfiguration(stripe(config)));
 }finally{if(previous.mode===undefined)delete process.env.STRIPE_MODE;else process.env.STRIPE_MODE=previous.mode;if(previous.id===undefined)delete process.env.STRIPE_LIVE_PORTAL_CONFIGURATION_ID;else process.env.STRIPE_LIVE_PORTAL_CONFIGURATION_ID=previous.id;}
});
