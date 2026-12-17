import {test} from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import {verifiedMembershipItem,membershipBenefitYear} from '../lib/membership-subscription-core';
import {paidMembershipBenefitPeriod,membershipBenefitDependencies} from '../lib/membership-benefit-period';
import {membershipPeriod} from '../lib/membership-period';
import {ticketPeriod} from '../lib/tickets/events';
const env={STRIPE_MODE:'test',STRIPE_ANNUAL_PRICE_ID:'price_legacy',STRIPE_STANDARD_ANNUAL_PRICE_ID:'price_annual',STRIPE_MONTHLY_PRICE_ID:'price_monthly',STRIPE_ANNUAL_PRODUCT_ID:'prod_annual',STRIPE_MONTHLY_PRODUCT_ID:'prod_monthly'};
function fixture(plan:'annual'|'monthly',legacy=false){const interval=plan==='monthly'?'month':'year',amount=plan==='monthly'?1999:legacy?14900:14999;return {id:'sub_first',livemode:false,status:'active',customer:'cus_owned',start_date:Date.parse('2026-12-17T12:00:00Z')/1000,cancel_at:null,cancel_at_period_end:false,metadata:{clerk_user_id:'user_owner',phase:'test',membership:legacy?'founding-annual':plan,membership_plan:plan,initial_membership_cents:plan==='monthly'?'1599':'9900'},items:{data:[{quantity:1,current_period_start:Date.parse('2026-12-17T12:00:00Z')/1000,current_period_end:Date.parse(plan==='monthly'?'2027-01-17T12:00:00Z':'2027-12-17T12:00:00Z')/1000,price:{id:plan==='monthly'?'price_monthly':legacy?'price_legacy':'price_annual',livemode:false,active:false,currency:'usd',unit_amount:amount,type:'recurring',product:plan==='monthly'?'prod_monthly':'prod_annual',recurring:{interval,interval_count:1,usage_type:'licensed'}}}]}};}
test('actual allowlisted subscription items recognize monthly, standard annual and archived legacy annual without migrating their amounts',()=>{
 for(const [plan,legacy] of [['annual',true],['annual',false],['monthly',false]] as const){const result=verifiedMembershipItem(fixture(plan,legacy),env)!;assert.equal(result.plan,plan);assert.equal(result.recurringCents,plan==='monthly'?1999:legacy?14900:14999);assert.equal(result.legacy,legacy);}
});
test('metadata alone, wrong mode/product/price/amount/cadence and extra subscription items never prove membership',()=>{
 const base=fixture('monthly');assert.equal(verifiedMembershipItem({...base,items:undefined},env),null);
 for(const patch of [{id:'price_unknown'},{unit_amount:1599},{currency:'eur'},{livemode:true},{product:'prod_annual'},{recurring:{interval:'year',interval_count:1,usage_type:'licensed'}},{recurring:{interval:'month',interval_count:2,usage_type:'licensed'}}]){const sub=structuredClone(base);Object.assign(sub.items.data[0].price,patch);assert.equal(verifiedMembershipItem(sub,env),null,JSON.stringify(patch));}
 for(const patch of [{livemode:true},{metadata:{...base.metadata,membership_plan:'annual'}},{metadata:{...base.metadata,membership_recurring_cents:'1599'}}])assert.equal(verifiedMembershipItem({...base,...patch},env),null);
 assert.equal(verifiedMembershipItem({...base,items:{data:[base.items.data[0],base.items.data[0]]}},env),null);
 assert.equal(verifiedMembershipItem(base,{...env,STRIPE_MONTHLY_PRODUCT_ID:undefined}),null);
});
test('billing renewal dates come from the actual monthly item and end-of-period cancellation remains exact',()=>{
 const sub=fixture('monthly');assert.equal(membershipPeriod(sub).renewsAt,sub.items.data[0].current_period_end);
 assert.deepEqual(membershipPeriod({...sub,cancel_at_period_end:true}),{renewsAt:null,activeUntil:sub.items.data[0].current_period_end});
});
test('monthly invoice anniversaries do not reset the calendar ticket year, including leap-day anchors',()=>{
 const anchor=Date.parse('2026-12-17T12:00:00Z')/1000,first=membershipBenefitYear(anchor,Date.parse('2026-12-17T12:00:00Z'));
 for(const at of ['2027-01-17','2027-02-17','2027-11-17'])assert.deepEqual(membershipBenefitYear(anchor,Date.parse(at+'T12:00:00Z')),first);
 assert.equal(membershipBenefitYear(anchor,Date.parse('2027-12-17T12:00:00Z')).start,first.end);
 const leap=membershipBenefitYear(Date.parse('2024-02-29T12:00:00Z')/1000,Date.parse('2025-03-01T12:00:00Z'));assert.equal(new Date(leap.start*1000).toISOString(),'2025-02-28T12:00:00.000Z');
 assert.deepEqual(ticketPeriod({state:'active-test',subscriptionId:'sub_monthly',periodStart:first.start,periodEnd:first.end},Date.parse('2027-03-17T12:00:00Z')),{start:first.start,end:first.end,subscriptionId:'sub_monthly'});
});
test('a monthly membership rejoining with a new subscription keeps its persisted first-paid ticket anchor',async()=>{
 const saved={...process.env};Object.assign(process.env,env);let anchor=0,invoiceReads=0;
 const db=()=>async(strings:TemplateStringsArray,...values:unknown[])=>{const sql=strings.join('?');if(sql.includes('SELECT anchor_start'))return anchor?[{anchor_start:anchor}]:[];if(sql.includes('to_regclass'))return [{name:null}];if(sql.includes('INSERT INTO ssc_membership_benefit_anchors')){anchor=Number(values[1]);return [{anchor_start:anchor}];}throw Error(sql);};
 const deps={db,ensure:async()=>{}} as unknown as typeof membershipBenefitDependencies;
 const first=fixture('monthly'),stripe={invoices:{list:()=>({async *[Symbol.asyncIterator](){invoiceReads++;yield {id:'in_first',livemode:false,status:'paid',currency:'usd',amount_paid:1599,billing_reason:'subscription_create',created:first.start_date,status_transitions:{paid_at:first.start_date+3600},parent:{subscription_details:{subscription:first.id}}};}})}} as unknown as Stripe;
 try{const before=await paidMembershipBenefitPeriod(stripe,'user_owner',first as unknown as Stripe.Subscription,[first as unknown as Stripe.Subscription],Date.parse('2027-01-17T12:00:00Z'),deps);const rejoined={...fixture('monthly'),id:'sub_rejoined',start_date:Date.parse('2027-03-01T12:00:00Z')/1000};const after=await paidMembershipBenefitPeriod(stripe,'user_owner',rejoined as unknown as Stripe.Subscription,[rejoined as unknown as Stripe.Subscription],Date.parse('2027-03-17T12:00:00Z'),deps);assert.equal(before.periodStart,first.start_date+3600,'the benefit year begins at confirmed payment, not the earlier subscription creation');assert.equal(before.periodStart,after.periodStart);assert.equal(before.periodEnd,after.periodEnd);assert.equal(after.subscriptionId,'sub_rejoined');assert.equal(invoiceReads,1);}finally{for(const key of Object.keys(process.env))if(!(key in saved))delete process.env[key];Object.assign(process.env,saved);}
});
