import {verifiedMembershipItem} from './membership-subscription-core';
import {validStripeSessionId} from "./stripe-mode";
import type Stripe from 'stripe';
import {clerkClient} from '@clerk/nextjs/server';
import {paidActivationName} from './activation-name';
import {inventoryDb} from './inventory-db';
import {getStripe} from './stripe';
import {checkoutStatus} from './checkout-status';
let ready:Promise<void>|undefined;
export function ensureActivation(){return ready||=(async()=>{const db=inventoryDb();await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-activation-schema',0))`,db`CREATE TABLE IF NOT EXISTS ssc_membership_activation_config(id boolean PRIMARY KEY DEFAULT true,started_at timestamptz NOT NULL DEFAULT now())`,db`INSERT INTO ssc_membership_activation_config(id) VALUES(true) ON CONFLICT DO NOTHING`,db`CREATE TABLE IF NOT EXISTS ssc_membership_activation(subscription_id text PRIMARY KEY,user_id text NOT NULL,session_id text NOT NULL UNIQUE,confirmed_at timestamptz NOT NULL DEFAULT now(),entered_at timestamptz)`,db`ALTER TABLE ssc_membership_activation ADD COLUMN IF NOT EXISTS member_name text`,db`ALTER TABLE ssc_membership_activation ADD COLUMN IF NOT EXISTS name_synced_at timestamptz`,db`CREATE TABLE IF NOT EXISTS ssc_member_onboarding(user_id text PRIMARY KEY,dismissed_at timestamptz NOT NULL DEFAULT now())`]);})().catch(e=>{ready=undefined;throw e;});}
export function verifiedActivation(session:Stripe.Checkout.Session,userId:string){const sub=session.subscription;return session.client_reference_id===userId&&session.metadata?.clerk_user_id===userId&&!!sub&&typeof sub==='object'&&sub.metadata.clerk_user_id===userId&&!!verifiedMembershipItem(sub)&&checkoutStatus(session).paid;}
export async function registerActivation(session:Stripe.Checkout.Session,userId:string){
 if(!verifiedActivation(session,userId))return null;
 await ensureActivation();
 const sub=session.subscription as Stripe.Subscription,db=inventoryDb(),name=paidActivationName(session,userId);
 await db`INSERT INTO ssc_membership_activation(subscription_id,user_id,session_id,member_name) SELECT ${sub.id},${userId},${session.id},${name} WHERE to_timestamp(${session.created})>=(SELECT started_at FROM ssc_membership_activation_config WHERE id) ON CONFLICT DO NOTHING`;
 // Old or delayed paid sessions may acquire their billing details on a later poll.
 await db`UPDATE ssc_membership_activation SET member_name=${name} WHERE subscription_id=${sub.id} AND user_id=${userId} AND member_name IS NULL AND ${name}::text IS NOT NULL AND entered_at IS NULL`;
 const record=(await db`SELECT session_id,entered_at,member_name,name_synced_at FROM ssc_membership_activation WHERE subscription_id=${sub.id} AND user_id=${userId}`)[0]||null;
 if(record?.member_name&&!record.name_synced_at){
  try{
   await (await clerkClient()).users.updateUser(userId,{firstName:record.member_name});
   await db`UPDATE ssc_membership_activation SET name_synced_at=now() WHERE subscription_id=${sub.id} AND user_id=${userId}`;
  }catch{/* Keep the paid checkout name on the transition and retry profile sync on the next poll. */}
 }
 return record;
}
export async function pendingActivation(userId:string){await ensureActivation();const row=(await inventoryDb()`SELECT session_id FROM ssc_membership_activation WHERE user_id=${userId} AND entered_at IS NULL ORDER BY confirmed_at DESC LIMIT 1`)[0];return row?`/membership/welcome?session_id=${encodeURIComponent(row.session_id)}`:null;}
export async function activationStatus(userId:string,sessionId:string){
 if(!validStripeSessionId(sessionId))return {state:'invalid' as const};
 const session=await getStripe().checkout.sessions.retrieve(sessionId,{expand:['subscription']});if(session.metadata?.clerk_user_id!==userId||session.client_reference_id!==userId)return {state:'invalid' as const};
 if(!verifiedActivation(session,userId))return {state:session.status==='expired'?'invalid' as const:'processing' as const};
 const record=await registerActivation(session,userId);return {state:record?.entered_at||!record?'entered' as const:'confirmed' as const,name:record?.member_name||paidActivationName(session,userId)};
}
export async function enterMembership(userId:string,sessionId:string){const status=await activationStatus(userId,sessionId);if(!['confirmed','entered'].includes(status.state))throw Error('Payment is not confirmed.');await inventoryDb()`UPDATE ssc_membership_activation SET entered_at=coalesce(entered_at,now()) WHERE user_id=${userId} AND session_id=${sessionId}`;return status;}
