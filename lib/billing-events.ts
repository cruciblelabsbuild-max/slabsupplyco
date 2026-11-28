import type Stripe from 'stripe';
import {getStripe} from './stripe';
import {matchesStripeMode} from './stripe-mode';
import {inventoryDb} from './inventory-db';
import {ensureCredit} from './store-credit';
import {referralBillingEvent} from './referrals';
import {orderCharge} from './stripe-charge';
export async function restoreRefundedCredit(charge:Stripe.Charge){
 if(!matchesStripeMode(charge)||!charge.refunded||!charge.customer)return;
 const stripe=getStripe(),customer=typeof charge.customer==='string'?charge.customer:charge.customer.id;await ensureCredit();
 for await(const session of stripe.checkout.sessions.list({customer,status:'complete',limit:100})){
  const userId=session.metadata?.clerk_user_id;if(!userId||!matchesStripeMode(session)||session.client_reference_id!==userId||!Number(session.metadata?.credit_cents))continue;
  const db=inventoryDb(),spend=(await db`SELECT s.amount_cents FROM ssc_credit_spend s JOIN ssc_checkouts c ON c.id=s.checkout_id WHERE c.session_id=${session.id} AND c.user_id=${userId} AND c.status='paid' AND s.status='posted' AND s.user_id=${userId}`)[0];if(!spend)continue;
  if((await orderCharge(stripe,session))?.id!==charge.id)continue;
  await db`INSERT INTO ssc_wallet_entries(id,user_id,amount_cents,reason,source_id) VALUES(${'refund-credit:'+session.id},${userId},${spend.amount_cents},'purchase_refund',${charge.id}) ON CONFLICT DO NOTHING`;return;
 }
}
export async function billingEvent(event:Stripe.Event){
 if(!matchesStripeMode(event))return;await referralBillingEvent(event);
 if(event.type==='charge.refunded')await restoreRefundedCredit(await getStripe().charges.retrieve((event.data.object as Stripe.Charge).id));
}
export async function recoverBillingEvents(){
 await ensureCredit();const db=inventoryDb(),cursor=(await db`SELECT value FROM ssc_billing_worker_config WHERE key='cursor'`)[0]?.value;
 const started=new Date().toISOString(),since=cursor?Date.parse(cursor):Date.now()-86400000;
 for await(const event of getStripe().events.list({created:{gte:Math.floor(since/1000)-600},types:['invoice.paid','checkout.session.completed','checkout.session.async_payment_succeeded','charge.refunded','charge.dispute.created'],limit:100}))await billingEvent(event);
 await db`INSERT INTO ssc_billing_worker_config(key,value) VALUES('cursor',${started}) ON CONFLICT(key) DO UPDATE SET value=excluded.value`;
}
