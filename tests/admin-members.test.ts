import {test} from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import {paidDirectoryMember} from '../lib/admin-members';
import {adminSignupEmail} from '../lib/email/events';
import {buildEmailContent,emailContentDependencies} from '../lib/email/content';
import {renderEmail} from '../lib/email/templates';
function subscription(){return {id:'sub_member',livemode:false,status:'active',start_date:1795996800,cancel_at:null,cancel_at_period_end:false,ended_at:null,metadata:{phase:'test',membership:'founding-annual',clerk_user_id:'user_member',initial_membership_cents:'9900'},customer:{id:'cus_member',livemode:false,name:'Avery Collector',email:'avery@example.com',metadata:{clerk_user_id:'user_member'}},latest_invoice:{id:'in_member',livemode:false,status:'paid',amount_paid:9900},items:{data:[{quantity:1,current_period_start:1795996800,current_period_end:1827532800,price:{id:'price_member',livemode:false,currency:'usd',unit_amount:14900,type:'recurring',product:'prod_member',recurring:{interval:'year',interval_count:1,usage_type:'licensed'}}}]}} as unknown as Stripe.Subscription;}
test('directory excludes unpaid accounts and wrong-mode or unrelated memberships',()=>{
 const previous=process.env.STRIPE_ANNUAL_PRICE_ID,previousProduct=process.env.STRIPE_ANNUAL_PRODUCT_ID;process.env.STRIPE_ANNUAL_PRICE_ID='price_member';process.env.STRIPE_ANNUAL_PRODUCT_ID='prod_member';
 try{const sub=subscription();assert.equal(paidDirectoryMember(sub)?.name,'Avery Collector');assert.equal(paidDirectoryMember(sub)?.initialCents,9900);
 (sub.latest_invoice as Stripe.Invoice).status='open';assert.equal(paidDirectoryMember(sub),null);
 assert.ok(paidDirectoryMember(sub,{confirmed_at:'2026-11-29T00:00:00Z',member_name:'Avery'}));
 sub.status='canceled';assert.equal(paidDirectoryMember(sub,{confirmed_at:'2026-11-29T00:00:00Z',member_name:null})?.renewsAt,null);
 sub.livemode=true;assert.equal(paidDirectoryMember(sub),null);sub.livemode=false;
 (sub.customer as Stripe.Customer).metadata.clerk_user_id='user_other';assert.equal(paidDirectoryMember(sub),null);
 }finally{if(previous===undefined)delete process.env.STRIPE_ANNUAL_PRICE_ID;else process.env.STRIPE_ANNUAL_PRICE_ID=previous;if(previousProduct===undefined)delete process.env.STRIPE_ANNUAL_PRODUCT_ID;else process.env.STRIPE_ANNUAL_PRODUCT_ID=previousProduct;}
});
test('internal signup alerts are live, initial paid invoice only, with stable retry identity',()=>{
 const mode=process.env.STRIPE_MODE;process.env.STRIPE_MODE='live';
 try{const event={livemode:true,type:'invoice.paid',data:{object:{id:'in_member',status:'paid',amount_paid:9900,billing_reason:'subscription_create',parent:{subscription_details:{subscription:'sub_member',metadata:{clerk_user_id:'user_member',membership:'founding-annual'}}}}}} as unknown as Stripe.Event;
 assert.equal(adminSignupEmail(event)?.id,'admin-membership:sub_member');assert.deepEqual(adminSignupEmail(event),adminSignupEmail({...event,id:'evt_retry'}));
 (event.data.object as Stripe.Invoice).billing_reason='subscription_cycle';assert.equal(adminSignupEmail(event),null);
 (event.data.object as Stripe.Invoice).billing_reason='subscription_create';(event.data.object as Stripe.Invoice).amount_paid=0;assert.equal(adminSignupEmail(event),null);
 (event.data.object as Stripe.Invoice).amount_paid=9900;event.livemode=false;assert.equal(adminSignupEmail(event),null);
 }finally{if(mode===undefined)delete process.env.STRIPE_MODE;else process.env.STRIPE_MODE=mode;}
});
test('internal email goes only to hello with the verified member and membership-only amount',async()=>{
 const mode=process.env.STRIPE_MODE,hello=process.env.EMAIL_HELLO,priceId=process.env.STRIPE_LIVE_ANNUAL_PRICE_ID,productId=process.env.STRIPE_LIVE_ANNUAL_PRODUCT_ID;process.env.STRIPE_LIVE_ANNUAL_PRICE_ID='price_member';process.env.STRIPE_LIVE_ANNUAL_PRODUCT_ID='prod_member';process.env.STRIPE_MODE='live';process.env.EMAIL_HELLO='hello@slabsupply.co';
 const sub=subscription();sub.livemode=true;sub.metadata.phase='live';sub.items.data[0].price.livemode=true;(sub.customer as Stripe.Customer).livemode=true;
 const invoice={id:'in_member',livemode:true,customer:'cus_member',status:'paid',amount_paid:49900,billing_reason:'subscription_create',created:1795996800,status_transitions:{paid_at:1795996800},parent:{subscription_details:{subscription:'sub_member'}}};
 const deps={user:async()=>({firstName:'Avery',fullName:'Avery Collector',primaryEmailAddressId:'email_one',emailAddresses:[{id:'email_one',emailAddress:'avery@example.com',verification:{status:'verified'}}]}),stripe:()=>({invoices:{retrieve:async()=>invoice},subscriptions:{retrieve:async()=>sub},customers:{retrieve:async()=>sub.customer}})} as unknown as typeof emailContentDependencies;
 try{const result=await buildEmailContent('admin_member_joined','user_member',{invoiceId:'in_member'},deps);
 assert.equal(result.to,'hello@slabsupply.co');assert.equal(result.data.memberEmail,'avery@example.com');assert.equal(result.data.membershipCents,9900);assert.match(result.data.ctaUrl,/\/trade-admin\/members$/);
 const rendered=renderEmail('admin_member_joined',result.data);assert.match(rendered.text,/Avery Collector/);assert.match(rendered.text,/\$99\.00/);assert.doesNotMatch(rendered.text,/\$499\.00/);assert.match(rendered.html,/email\/logo.png/);
 invoice.customer='cus_other';await assert.rejects(buildEmailContent('admin_member_joined','user_member',{invoiceId:'in_member'},deps));invoice.customer='cus_member';invoice.status='open';await assert.rejects(buildEmailContent('admin_member_joined','user_member',{invoiceId:'in_member'},deps));
 }finally{if(mode===undefined)delete process.env.STRIPE_MODE;else process.env.STRIPE_MODE=mode;if(hello===undefined)delete process.env.EMAIL_HELLO;else process.env.EMAIL_HELLO=hello;if(priceId===undefined)delete process.env.STRIPE_LIVE_ANNUAL_PRICE_ID;else process.env.STRIPE_LIVE_ANNUAL_PRICE_ID=priceId;if(productId===undefined)delete process.env.STRIPE_LIVE_ANNUAL_PRODUCT_ID;else process.env.STRIPE_LIVE_ANNUAL_PRODUCT_ID=productId;}
});
