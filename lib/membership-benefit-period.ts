import type Stripe from 'stripe';
import {inventoryDb} from './inventory-db';
import {membershipBenefitYear,verifiedMembershipItem} from './membership-subscription-core';
let ready:Promise<void>|undefined;
export function ensureMembershipBenefitAnchors(){return ready||=(async()=>{await inventoryDb()`CREATE TABLE IF NOT EXISTS ssc_membership_benefit_anchors(user_id text PRIMARY KEY,anchor_start bigint NOT NULL CHECK(anchor_start>0),created_at timestamptz NOT NULL DEFAULT now())`;})().catch(error=>{ready=undefined;throw error;});}
/** Monthly billing does not create a new ticket year. The anchor survives subscription cancellation and rejoining. */
export const membershipBenefitDependencies={db:inventoryDb,ensure:ensureMembershipBenefitAnchors};
export async function paidMembershipBenefitPeriod(stripe:Stripe,userId:string,current:Stripe.Subscription,subscriptions:Stripe.Subscription[],now=Date.now(),deps=membershipBenefitDependencies){
 const verified=verifiedMembershipItem(current);if(!verified||current.metadata.clerk_user_id!==userId)throw Error('Membership benefit period unavailable.');
 if(verified.plan==='annual')return {subscriptionId:current.id,periodStart:verified.periodStart,periodEnd:verified.periodEnd};
 await deps.ensure();const db=deps.db();
 let anchor=Number((await db`SELECT anchor_start FROM ssc_membership_benefit_anchors WHERE user_id=${userId}`)[0]?.anchor_start||0);
 if(!anchor){
  const customerId=typeof current.customer==='string'?current.customer:current.customer.id;
  const known=new Map(subscriptions.filter(sub=>sub.metadata.clerk_user_id===userId&&verifiedMembershipItem(sub)).map(sub=>[sub.id,sub]));
  let earliest=Infinity;
  for await(const invoice of stripe.invoices.list({customer:customerId,status:'paid',limit:100})){
   const id=typeof invoice.parent?.subscription_details?.subscription==='string'?invoice.parent.subscription_details.subscription:invoice.parent?.subscription_details?.subscription?.id;
   if(!id||invoice.livemode!==current.livemode||invoice.currency!=='usd'||invoice.amount_paid<=0||invoice.status!=='paid')continue;
   let sub=known.get(id);if(!sub){const candidate=await stripe.subscriptions.retrieve(id);if(candidate.metadata.clerk_user_id!==userId||!verifiedMembershipItem(candidate))continue;sub=candidate;known.set(id,candidate);}
   if(invoice.billing_reason==='subscription_create'&&sub.metadata.initial_membership_cents!==undefined&&Number(sub.metadata.initial_membership_cents)<=0)continue;
   // Preserve old annual anniversaries; new plans begin their benefit year at confirmed payment.
   const item=verifiedMembershipItem(sub)!;
   const paidAt=invoice.status_transitions.paid_at||invoice.created;
   const at=item.legacy&&item.plan==='annual'?(sub.start_date||paidAt):paidAt;
   if(Number.isSafeInteger(at)&&at>0)earliest=Math.min(earliest,at);
  }
  const table=(await db`SELECT to_regclass('public.ssc_member_tickets') AS name`)[0]?.name;
  if(table){const earlier=Number((await db`SELECT min(period_start) AS start FROM ssc_member_tickets WHERE user_id=${userId}`)[0]?.start||0);if(earlier>0)earliest=Math.min(earliest,earlier);}
  if(!Number.isFinite(earliest))throw Error('Paid membership benefit anchor unavailable.');
  anchor=Number((await db`INSERT INTO ssc_membership_benefit_anchors(user_id,anchor_start) VALUES(${userId},${earliest}) ON CONFLICT(user_id) DO UPDATE SET anchor_start=least(ssc_membership_benefit_anchors.anchor_start,excluded.anchor_start) RETURNING anchor_start`)[0].anchor_start);
 }
 const year=membershipBenefitYear(anchor,now);return {subscriptionId:current.id,periodStart:year.start,periodEnd:year.end};
}
