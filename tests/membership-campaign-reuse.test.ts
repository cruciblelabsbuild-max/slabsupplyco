import {test} from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import type {InventoryCheckout} from '../lib/inventory-db';
import {campaignOfferMetadata} from '../lib/membership-campaign-core';
import {reusableIncompleteCampaign} from '../lib/membership-campaign-reuse';
const metadata={...campaignOfferMetadata('prod_annual'),membership:'founding-annual',phase:'test',clerk_user_id:'user_one',reservation_id:'checkout-one',card_cents:'1000',credit_cents:'0'};
const checkout={id:'checkout-one',user_id:'user_one',cart_hash:'same',session_id:'cs_test_one',status:'open',payload:{customer:'cus_one',metadata}} as unknown as InventoryCheckout;
const sub={id:'sub_one',status:'incomplete',livemode:false,customer:'cus_one',metadata,items:{data:[{price:{id:'price_annual',unit_amount:14900,recurring:{interval:'year'}}}]}} as unknown as Stripe.Subscription;
const session={id:'cs_test_one',livemode:false,mode:'subscription',status:'open',payment_status:'unpaid',customer:'cus_one',client_reference_id:'user_one',metadata,subscription:'sub_one',amount_subtotal:15900,total_details:{amount_discount:6000}} as unknown as Stripe.Checkout.Session;
const base={checkout,session,subscriptions:[sub],userId:'user_one',customerId:'cus_one',hash:'same',priceId:'price_annual',phase:'test' as const};

test('one owned incomplete subscription can resume only its still-open identical campaign checkout',()=>{
 assert.equal(reusableIncompleteCampaign(base),true);
 assert.equal(reusableIncompleteCampaign({...base,session:{...session,subscription:null}}),true); // Reservation metadata proves the relationship before Checkout expands it.
 for(const patch of [{hash:'other'},{userId:'other'},{customerId:'cus_other'},{priceId:'price_other'},{phase:'live' as const},{checkout:undefined},{subscriptions:[]},{subscriptions:[sub,sub]},{checkout:{...checkout,cart_hash:'other'}},{checkout:{...checkout,session_id:'cs_other'}},{checkout:{...checkout,status:'paid' as const}}])assert.equal(reusableIncompleteCampaign({...base,...patch}),false);
});

test('active, unmatched, altered, expired, paid or other-account quotes retain the duplicate-membership guard',()=>{
 for(const status of ['active','past_due','canceled'])assert.equal(reusableIncompleteCampaign({...base,subscriptions:[{...sub,status} as Stripe.Subscription]}),false);
 for(const patch of [{status:'expired'},{payment_status:'paid'},{amount_subtotal:14900},{metadata:{...metadata,membership_discount_cents:'5000'}},{metadata:{...metadata,clerk_user_id:'other'}},{metadata:{...metadata,reservation_id:'other'}},{total_details:{amount_discount:5000}}])assert.equal(reusableIncompleteCampaign({...base,session:{...session,...patch} as Stripe.Checkout.Session}),false);
 assert.equal(reusableIncompleteCampaign({...base,session:{...session,subscription:null},subscriptions:[{...sub,metadata:{...metadata,reservation_id:'other'}}]}),false);
 assert.equal(reusableIncompleteCampaign({...base,subscriptions:[{...sub,customer:'cus_other'}]}),false);
});
