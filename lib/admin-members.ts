import type Stripe from 'stripe';
import {getStripe} from './stripe';
import {matchesStripeMode,matchesStripePhase} from './stripe-mode';
import {isMembershipMetadata,type MembershipPlan} from './membership-plan';
import {verifiedMembershipItem} from './membership-subscription-core';
import {membershipPeriod} from './membership-period';
import {ensureActivation} from './membership-activation';
import {inventoryDb} from './inventory-db';

export type AdminMember={id:string;name:string;email:string;status:string;joinedAt:number;renewsAt:number|null;endsAt:number|null;initialCents:number|null;plan:MembershipPlan;interval:'year'|'month';recurringCents:number};
export function paidDirectoryMember(subscription:Stripe.Subscription,activation?:{confirmed_at:string;member_name:string|null}):AdminMember|null{
 const customer=subscription.customer,invoice=subscription.latest_invoice;
 if(!matchesStripeMode(subscription)||!matchesStripePhase(subscription.metadata.phase)||!isMembershipMetadata(subscription.metadata)||!subscription.metadata.clerk_user_id||typeof customer==='string'||customer.deleted||!matchesStripeMode(customer)||customer.metadata.clerk_user_id!==subscription.metadata.clerk_user_id)return null;
 const item=verifiedMembershipItem(subscription);if(!item)return null;
 const paid=invoice&&typeof invoice==='object'&&matchesStripeMode(invoice)&&invoice.status==='paid'&&invoice.amount_paid>0;
 if(!activation&&!paid)return null;
 const period=membershipPeriod(subscription),initial=Number(subscription.metadata.initial_membership_cents);
 return {id:subscription.metadata.clerk_user_id,name:customer.name||activation?.member_name||'Member',email:customer.email||'',status:subscription.status,joinedAt:activation?Math.floor(Date.parse(activation.confirmed_at)/1000):subscription.start_date,renewsAt:subscription.status==='active'?period.renewsAt:null,endsAt:subscription.ended_at||period.activeUntil,initialCents:Number.isSafeInteger(initial)&&initial>0?initial:null,plan:item.plan,interval:item.interval,recurringCents:item.recurringCents};
}
export async function listAdminMembers(cursor?:string){
 if(cursor&&!/^sub_[A-Za-z0-9]{1,200}$/.test(cursor))throw Error('Invalid member cursor.');
 await ensureActivation();
 const page=await getStripe().subscriptions.list({status:'all',limit:50,expand:['data.customer','data.latest_invoice'],...(cursor?{starting_after:cursor}:{})});
 const ids=page.data.map(s=>s.id),activations=await inventoryDb()`SELECT subscription_id,confirmed_at::text,member_name FROM ssc_membership_activation WHERE subscription_id=ANY(${ids}::text[])` as {subscription_id:string;confirmed_at:string;member_name:string|null}[];
 const members=page.data.flatMap(subscription=>{const member=paidDirectoryMember(subscription,activations.find(a=>a.subscription_id===subscription.id));return member?[member]:[];});
 return {members:members.filter((m,i)=>members.findIndex(v=>v.id===m.id)===i),nextCursor:page.has_more?page.data.at(-1)?.id||null:null};
}
