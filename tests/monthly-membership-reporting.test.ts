import {test} from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import {PGlite} from '@electric-sql/pglite';
import {paidDirectoryMember} from '../lib/admin-members';
import {metaPageAllowed,purchaseDetails} from '../lib/meta/core';
import {registrationEvent,conversionEvent,firstMembershipUpdateSql,paidCheckoutCaptureSql} from '../lib/meta/server';
import {checkoutMeasurement} from '../lib/checkout-measurement';
import {stripeEmailEvent} from '../lib/email/events';
import {buildEmailContent,emailContentDependencies} from '../lib/email/content';
import {renderEmail} from '../lib/email/templates';
const now=Date.now(),start=Math.floor(now/1000)-3600,end=start+30*86400;
const context={client_user_agent:'Test Browser',fbp:'fb.1.1700000000000.valid'};
const session={id:'cs_live_monthly',livemode:true,created:Math.floor(now/1000)-60,status:'complete',payment_status:'paid',currency:'usd',amount_total:1599,client_reference_id:'user_one',metadata:{phase:'live',kind:'membership-v2',clerk_user_id:'user_one',membership:'monthly',membership_plan:'monthly'}};
function subscription(){return {id:'sub_monthly',livemode:false,status:'active',start_date:start,cancel_at:null,cancel_at_period_end:false,ended_at:null,metadata:{phase:'test',membership:'monthly',membership_plan:'monthly',clerk_user_id:'user_one',initial_membership_cents:'1599'},customer:{id:'cus_one',livemode:false,name:'Avery Collector',email:'avery@example.com',metadata:{clerk_user_id:'user_one'}},latest_invoice:{id:'in_one',livemode:false,status:'paid',amount_paid:1599},items:{data:[{quantity:1,current_period_start:start,current_period_end:end,price:{id:'price_monthly',livemode:false,currency:'usd',unit_amount:1999,type:'recurring',product:'prod_monthly',recurring:{interval:'month',interval_count:1,usage_type:'licensed'}}}]}} as unknown as Stripe.Subscription;}
async function testBilling<T>(run:()=>Promise<T>|T){
 const env={STRIPE_MODE:'test',STRIPE_MONTHLY_PRICE_ID:'price_monthly',STRIPE_MONTHLY_PRODUCT_ID:'prod_monthly'},saved=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
 Object.assign(process.env,env);try{return await run();}finally{for(const key of Object.keys(env)){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];}}
}

test('Meta accepts only validated billing-plan queries on public pages',()=>{
 for(const plan of ['annual','monthly'])for(const page of ['/membership','/join','/checkout'])assert.equal(metaPageAllowed(`https://www.slabsupply.co${page}?plan=${plan}`),true);
 for(const plan of ['invalid','MONTHLY','private@example.com',''])assert.equal(metaPageAllowed(`https://www.slabsupply.co/join?plan=${encodeURIComponent(plan)}`),false);
 assert.equal(metaPageAllowed('https://www.slabsupply.co/sign-in?plan=monthly'),false);
});

test('both new plans and legacy annual produce owned purchase and first-registration events with stable IDs',()=>{
 for(const plan of ['monthly','annual','founding-annual']){
  const paid={...session,metadata:{...session.metadata,membership:plan,membership_plan:plan==='monthly'?'monthly':'annual'}};
  assert.equal(purchaseDetails(paid,'user_one',now)?.membership,true);assert.equal(purchaseDetails(paid,'user_one',now)?.value,15.99);
  const registration=registrationEvent(paid,'user_one',context,true,now);assert.equal(registration?.event_name,'CompleteRegistration');
  assert.equal(registration?.event_id,conversionEvent(paid,'user_one',context,now)?.event_id+'-membership');
  assert.equal(registrationEvent(paid,'user_one',context,false,now),null);assert.equal(registrationEvent({...paid,payment_status:'unpaid'},'user_one',context,true,now),null);
 }
 const mismatch={...session,metadata:{...session.metadata,membership_plan:'annual'}};assert.equal(purchaseDetails(mismatch,'user_one',now)?.membership,false);assert.equal(registrationEvent(mismatch,'user_one',context,true,now),null);
 const cards={...session,metadata:{phase:'live',kind:'bag-order-v2',clerk_user_id:'user_one'}};assert.equal(registrationEvent(cards,'user_one',context,true,now),null);
});

test('a monthly recurring checkout is measured as membership rather than a card-only checkout',()=>{
 const open={...session,status:'open'};
 const measured=checkoutMeasurement(open,'user_one',true);assert.equal(measured?.membership,true);assert.equal(measured?.value,15.99);
 assert.equal(checkoutMeasurement({...open,livemode:false},'user_one',true),null);
 assert.equal(checkoutMeasurement(open,'different_user',true),null);
});

test('first-paid reporting uses positive paid membership history across both plans, refunds, and stock conflicts',async()=>{
 const db=new PGlite();try{
  await db.exec(`CREATE TABLE ssc_checkouts(session_id text,user_id text,status text,payload jsonb,created_at timestamptz);CREATE TABLE ssc_marketing_checkouts(session_id text,user_id text,includes_membership boolean,first_membership boolean DEFAULT false,paid_at timestamptz,created_at timestamptz);`);
  const payload=(plan:string,gross='1999',discount='0')=>JSON.stringify({metadata:{membership:plan,membership_cents:gross,membership_discount_cents:discount}});
  const addCurrent=async(id:string,user:string,plan='monthly',gross='1999',discount='0',status='paid',includes=true)=>{
   await db.query(`INSERT INTO ssc_checkouts VALUES($1,$2,$3,$4::jsonb,'2026-12-17')`,[id,user,status,payload(plan,gross,discount)]);
   await db.query(`INSERT INTO ssc_marketing_checkouts VALUES($1,$2,$3,false,NULL,'2026-12-17')`,[id,user,includes]);
  };
  const first=async(id:string)=>(await db.query<{first_membership:boolean}>(firstMembershipUpdateSql,[id])).rows[0].first_membership;
  for(const plan of ['founding-annual','annual','monthly'])for(const status of ['paid','refunded','conflict']){
   const id=plan+'-'+status;
   await db.query(`INSERT INTO ssc_checkouts VALUES($1,$2,$3,$4::jsonb,'2026-12-01')`,['old-'+id,id,status,payload(plan)]);
   await addCurrent('new-'+id,id);
   assert.equal(await first('new-'+id),false,id);
  }
  for(const [status,gross,discount] of [['paid','0','0'],['refunded','14900','14900'],['conflict','1999','1999'],['open','1999','0'],['released','1999','0'],['paid','broken','0']]){
   const id='not-paid-'+status+'-'+gross;
   await db.query(`INSERT INTO ssc_checkouts VALUES($1,$2,$3,$4::jsonb,'2026-12-01')`,['old-'+id,id,status,payload('annual',gross,discount)]);
   await addCurrent('new-'+id,id);
   assert.equal(await first('new-'+id),true,id);
  }
  for(const status of ['paid','refunded','conflict']){
   await addCurrent('first-'+status,'first-'+status,'monthly','1999','400',status);
   assert.equal(await first('first-'+status),true,status);assert.equal((await db.query(paidCheckoutCaptureSql,['first-'+status])).rows.length,1,status);
  }
  for(const [id,plan,gross,discount,status,includes] of [
   ['free','monthly','1999','1999','paid',true],['cards','','0','0','paid',false],['unpaid','monthly','1999','0','open',true],['malformed','monthly','invalid','0','paid',true],
  ] as const){await addCurrent(id,id,plan,gross,discount,status,includes);assert.equal(await first(id),false,id);}
   for(const status of ['refunded','conflict']){
   const id='card-only-'+status;await addCurrent(id,id,'','0','0',status,false);
   assert.equal((await db.query(paidCheckoutCaptureSql,[id])).rows.length,0,id);
   const free='free-'+status;await addCurrent(free,free,'monthly','1999','1999',status);
   assert.equal((await db.query(paidCheckoutCaptureSql,[free])).rows.length,0,free);
  }
  assert.equal((await db.query(paidCheckoutCaptureSql,['unpaid'])).rows.length,0);
 }finally{await db.close();}
});

test('the paid member directory reports the verified monthly plan, amount, and period',async()=>testBilling(()=>{
 const sub=subscription(),member=paidDirectoryMember(sub);
 assert.equal(member?.plan,'monthly');assert.equal(member?.interval,'month');assert.equal(member?.recurringCents,1999);assert.equal(member?.initialCents,1599);assert.equal(member?.renewsAt,end);
 sub.items.data[0].price.unit_amount=14900;assert.equal(paidDirectoryMember(sub),null);
 sub.items.data[0].price.unit_amount=1999;(sub.latest_invoice as Stripe.Invoice).amount_paid=0;assert.equal(paidDirectoryMember(sub),null);
}));

test('monthly invoice lifecycle notices retain their stable initial, renewal, failed, and ended identities',async()=>testBilling(()=>{
 const metadata={clerk_user_id:'user_one',membership:'monthly',membership_plan:'monthly'},invoice={id:'in_monthly',status:'paid',amount_paid:1599,amount_remaining:0,billing_reason:'subscription_create',parent:{subscription_details:{subscription:'sub_monthly',metadata}}};
 const event={type:'invoice.paid',livemode:false,data:{object:invoice}} as unknown as Stripe.Event;
 assert.equal(stripeEmailEvent(event)?.id,'membership:sub_monthly');
 invoice.billing_reason='subscription_cycle';assert.equal(stripeEmailEvent(event)?.id,'renewal:in_monthly');
 event.type='invoice.payment_failed';invoice.status='open';invoice.amount_remaining=1999;assert.equal(stripeEmailEvent(event)?.id,'payment-failed:in_monthly');
 const ended={type:'customer.subscription.deleted',livemode:false,data:{object:{...subscription(),status:'canceled'}}} as unknown as Stripe.Event;assert.equal(stripeEmailEvent(ended)?.id,'membership-ended:sub_monthly');
}));

test('monthly welcome and renewal receipts use verified membership-only amounts and month cadence',async()=>testBilling(async()=>{
 const sub=subscription(),invoice={id:'in_monthly',livemode:false,customer:'cus_one',status:'paid',amount_paid:11599,billing_reason:'subscription_create',created:start,status_transitions:{paid_at:start},parent:{subscription_details:{subscription:'sub_monthly'}}};
 const deps={user:async()=>({firstName:'Avery',fullName:'Avery Collector',primaryEmailAddressId:'email',emailAddresses:[{id:'email',emailAddress:'avery@example.com',verification:{status:'verified'}}]}),stripe:()=>({invoices:{retrieve:async()=>invoice},subscriptions:{retrieve:async()=>sub}})} as unknown as typeof emailContentDependencies;
 const welcome=await buildEmailContent('membership_confirmed','user_one',{invoiceId:invoice.id},deps);
 assert.equal(welcome.data.membershipPlan,'monthly');assert.equal(welcome.data.recurringCents,1999);assert.equal(welcome.data.membershipCents,1599);
 const message=renderEmail('membership_confirmed',welcome.data);assert.match(message.text,/\$15.99 for this month/);assert.doesNotMatch(message.text,/\$115.99|for this year|Annual membership/);assert.match(message.text,/one general-admission Collect-A-Con ticket each membership year/);assert.match(message.html,/monthly membership is active/);
 invoice.billing_reason='subscription_cycle';invoice.amount_paid=1999;
 const renewed=await buildEmailContent('membership_renewed','user_one',{invoiceId:invoice.id},deps),renewal=renderEmail('membership_renewed',renewed.data);
 assert.equal(renewal.subject,'Another month of good finds.');assert.match(renewal.text,/Monthly payment: \$19.99/);assert.doesNotMatch(renewal.text,/Annual payment|another year/);
 invoice.billing_reason='subscription_create';invoice.amount_paid=1599;sub.items.data[0].price.id='price_unrecognized';await assert.rejects(buildEmailContent('membership_confirmed','user_one',{invoiceId:invoice.id},deps));
}));
