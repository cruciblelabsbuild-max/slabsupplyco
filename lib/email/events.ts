import {isMembershipMetadata} from '../membership-plan';
import {collectMemberMarketing} from './marketing';
import {ensureCredit} from "../store-credit";
import {matchesStripeMode,matchesStripePhase} from "../stripe-mode";
import {stripeMode} from '../stripe-mode';
import type Stripe from 'stripe';
import {createHash} from 'node:crypto';
import {inventoryDb} from '../inventory-db';
import {getStripe} from '../stripe';
import {orderCharge} from '../stripe-charge';
import {ensureShipping} from '../shipping/store';
import {ensureTickets} from '../tickets/store';
import {ensureGrails} from '../grail-data';
import {enqueueEmail,ensureEmail} from './store';
import type {EmailType} from './templates';
export function stripeEmailEvent(event:Stripe.Event):{id:string;type:EmailType;userId:string;source:Record<string,unknown>}|null{
 if(!matchesStripeMode(event))return null;
 const object=event.data.object;
 if(event.type==='invoice.paid'){
  const invoice=object as Stripe.Invoice,sub=invoice.parent?.subscription_details;
  const userId=sub?.metadata?.clerk_user_id;
  if(invoice.status==='paid'&&invoice.amount_paid>0&&invoice.billing_reason==='subscription_create'&&sub?.subscription&&userId&&isMembershipMetadata(sub.metadata))return {id:`membership:${typeof sub.subscription==='string'?sub.subscription:sub.subscription.id}`,type:'membership_confirmed',userId,source:{invoiceId:invoice.id}};
 }
 if(event.type==='invoice.paid'||event.type==='invoice.payment_failed'){
  const invoice=object as Stripe.Invoice,sub=invoice.parent?.subscription_details,userId=sub?.metadata?.clerk_user_id;
  if(userId&&sub?.subscription&&isMembershipMetadata(sub.metadata)){
   if(event.type==='invoice.paid'&&invoice.status==='paid'&&invoice.amount_paid>0&&invoice.billing_reason==='subscription_cycle')return {id:`renewal:${invoice.id}`,type:'membership_renewed',userId,source:{invoiceId:invoice.id}};
   if(event.type==='invoice.payment_failed'&&invoice.status==='open'&&invoice.amount_remaining>0)return {id:`payment-failed:${invoice.id}`,type:'membership_payment_failed',userId,source:{invoiceId:invoice.id}};
  }
 }
 if(event.type==='customer.subscription.updated'||event.type==='customer.subscription.deleted'){
  const sub=object as Stripe.Subscription,userId=sub.metadata.clerk_user_id;
  if(userId&&isMembershipMetadata(sub.metadata)&&sub.status==='canceled')return {id:`membership-ended:${sub.id}`,type:'membership_ended',userId,source:{subscriptionId:sub.id}};
  if(userId&&isMembershipMetadata(sub.metadata)&&(sub.cancel_at_period_end||sub.cancel_at||sub.status==='canceled'))return {id:`cancellation:${sub.id}:${sub.canceled_at||sub.cancel_at||0}`,type:'membership_cancelled',userId,source:{subscriptionId:sub.id}};
 }
 return null;
}
const originalTypes=new Set<EmailType>(['membership_confirmed','membership_cancelled']);
export function adminSignupEmail(event:Stripe.Event){
 const item=stripeEmailEvent(event);
 return stripeMode()==='live'&&item?.type==='membership_confirmed'?{...item,id:'admin-'+item.id,type:'admin_member_joined' as const}:null;
}
export const refundEmailDependencies={stripe:getStripe,db:inventoryDb,charge:orderCharge};
export async function refundEmailEvent(event:Stripe.Event,deps=refundEmailDependencies){
 if(!matchesStripeMode(event)||!['refund.created','refund.updated'].includes(event.type))return null;
 const refund=event.data.object as Stripe.Refund;if(refund.status!=='succeeded'||refund.currency!=='usd'||refund.amount<1||!refund.charge)return null;
 const stripe=deps.stripe(),charge=await stripe.charges.retrieve(typeof refund.charge==='string'?refund.charge:refund.charge.id);
 if(!matchesStripeMode(charge)||!charge.paid)return null;
 const intent=typeof charge.payment_intent==='string'?charge.payment_intent:charge.payment_intent?.id;
 const customer=typeof charge.customer==='string'?charge.customer:charge.customer?.id;
 // Subscription-mode checkout pays through an invoice, not session.payment_intent.
 // Search only this charge's customer and verify the exact underlying charge.
 const searches=[...(intent?[{payment_intent:intent,limit:100}]:[]),...(customer?[{customer,status:'complete' as const,limit:100}]:[])];
 const seen=new Set<string>();
 for(const search of searches)for await(const session of stripe.checkout.sessions.list(search)){
  if(seen.has(session.id))continue;seen.add(session.id);
  const userId=session.metadata?.clerk_user_id;
  if(!userId||!matchesStripeMode(session)||session.payment_status!=='paid'||session.status!=='complete'||session.client_reference_id!==userId||!matchesStripePhase(session.metadata?.phase)||!['card-order-v1','bag-order-v2'].includes(session.metadata?.kind||''))continue;
  if(!(await deps.db()`SELECT id FROM ssc_checkouts WHERE session_id=${session.id} AND user_id=${userId} AND status IN ('paid','conflict','refunded')`).length)continue;
  const paidCharge=await deps.charge(stripe,session);if(paidCharge?.id!==charge.id)continue;
  return {id:`refund:${refund.id}`,type:'order_refunded' as const,userId,source:{sessionId:session.id,refundId:refund.id}};
 }
 return null;
}
export async function captureStripeEmail(event:Stripe.Event){
 if(!matchesStripeMode(event))return;await ensureEmail();const db=inventoryDb(),boundaries=await db`SELECT key,value FROM ssc_email_config WHERE key IN ('started_at','workflow_v2_started_at')`;
 const boundary=(key:string)=>boundaries.find(r=>r.key===key)?.value;
 let item=stripeEmailEvent(event);
 if(!item&&event.created*1000>=Date.parse(boundary('workflow_v2_started_at')))item=await refundEmailEvent(event);
 if(!item||event.created*1000<Date.parse(boundary(originalTypes.has(item.type)?'started_at':'workflow_v2_started_at'))-1000)return;
 await enqueueEmail(item.id,item.type,item.userId,item.source);
 const admin=adminSignupEmail(event);
 if(admin){const start=(await db`SELECT value FROM ssc_email_config WHERE key='admin_member_alerts_started_at'`)[0]?.value;if(start&&event.created*1000>=Date.parse(start)-1000)await enqueueEmail(admin.id,admin.type,admin.userId,admin.source);}
}
/** New notices start at deployment, without backfilling historical member activity. */
export function workflowEmailQueries(start:string){const db=inventoryDb();return [
 db`INSERT INTO ssc_email_outbox(id,type,user_id,source) SELECT 'trade-info:'||e.id,'trade_more_info',t.user_id,jsonb_build_object('tradeId',t.id,'eventId',e.id::text) FROM ssc_trade_events e JOIN ssc_trades_v3 t ON t.id=e.trade_id WHERE e.action='request_info' AND e.created_at>=${start}::timestamptz ON CONFLICT DO NOTHING`,
 db`INSERT INTO ssc_email_outbox(id,type,user_id,source) SELECT 'trade-received:'||t.id,'trade_received',t.user_id,jsonb_build_object('tradeId',t.id,'eventId',e.id::text) FROM ssc_trade_events e JOIN ssc_trades_v3 t ON t.id=e.trade_id WHERE e.action='stage' AND e.data->>'state'='received' AND e.created_at>=${start}::timestamptz ON CONFLICT DO NOTHING`,
 db`INSERT INTO ssc_email_outbox(id,type,user_id,source) SELECT 'trade-declined:'||t.id,'trade_declined',t.user_id,jsonb_build_object('tradeId',t.id,'eventId',e.id::text) FROM ssc_trade_events e JOIN ssc_trades_v3 t ON t.id=e.trade_id WHERE e.action='decline' AND e.created_at>=${start}::timestamptz ON CONFLICT DO NOTHING`,
 db`INSERT INTO ssc_email_outbox(id,type,user_id,source) SELECT 'trade-return-started:'||t.id,'trade_return_started',t.user_id,jsonb_build_object('tradeId',t.id,'eventId',e.id::text) FROM ssc_trade_events e JOIN ssc_trades_v3 t ON t.id=e.trade_id WHERE (e.action='inspection_decline' OR (e.action='decline_offer' AND EXISTS(SELECT 1 FROM ssc_trade_offers o WHERE o.id::text=e.data->>'offerId' AND o.trade_id=t.id AND o.data->>'kind'='inspection'))) AND e.created_at>=${start}::timestamptz ON CONFLICT DO NOTHING`,
 db`INSERT INTO ssc_email_outbox(id,type,user_id,source) SELECT 'trade-return-shipped:'||s.id,'trade_return_shipped',t.user_id,jsonb_build_object('tradeId',t.id,'shipmentId',s.id) FROM ssc_trade_shipping s JOIN ssc_trades_v3 t ON t.id=s.trade_id WHERE s.direction='return' AND s.status='in_transit' AND s.updated_at>=${start}::timestamptz ON CONFLICT DO NOTHING`,
 db`INSERT INTO ssc_email_outbox(id,type,user_id,source) SELECT 'trade-return-delivered:'||s.id,'trade_return_delivered',t.user_id,jsonb_build_object('tradeId',t.id,'shipmentId',s.id) FROM ssc_trade_shipping s JOIN ssc_trades_v3 t ON t.id=s.trade_id WHERE s.direction='return' AND s.status='delivered' AND s.updated_at>=${start}::timestamptz ON CONFLICT DO NOTHING`,
 db`INSERT INTO ssc_email_outbox(id,type,user_id,source) SELECT 'trade-address:'||s.id,'trade_address_needed',t.user_id,jsonb_build_object('tradeId',t.id,'shipmentId',s.id) FROM ssc_trade_shipping s JOIN ssc_trades_v3 t ON t.id=s.trade_id WHERE s.reason_code='address' AND s.approved_at IS NOT NULL AND s.offer_id=t.current_offer_id AND t.accepted_offer_id IS NOT NULL AND s.updated_at>=${start}::timestamptz ON CONFLICT DO NOTHING`,
 db`INSERT INTO ssc_email_outbox(id,type,user_id,source) SELECT 'order-delivered:'||s.id,'order_delivered',s.user_id,jsonb_build_object('sessionId',s.session_id) FROM ssc_order_shipping s JOIN ssc_checkouts c ON c.id=s.checkout_id WHERE s.status='delivered' AND c.status='paid' AND s.updated_at>=${start}::timestamptz ON CONFLICT DO NOTHING`,
 db`INSERT INTO ssc_email_outbox(id,type,user_id,source) SELECT 'member-ticket-request:'||id,'member_ticket_requested',user_id,jsonb_build_object('ticketId',id) FROM ssc_member_tickets WHERE requested_at>=${start}::timestamptz ON CONFLICT DO NOTHING`,
 ];}
export function offerEmailQuery(start:string,workflowStart:string){const db=inventoryDb();return db`INSERT INTO ssc_email_outbox(id,type,user_id,source)
 SELECT 'trade-offer:'||o.id,CASE WHEN e.created_at>=${workflowStart}::timestamptz AND (o.version>1 OR o.data->>'kind'='inspection') THEN 'trade_revised_offer' ELSE 'trade_offer' END,t.user_id,jsonb_build_object('tradeId',t.id,'offerId',o.id) FROM ssc_trade_offers o JOIN ssc_trades_v3 t ON t.id=o.trade_id JOIN ssc_trade_events e ON e.trade_id=t.id AND e.action='offer' AND e.data->>'id'=o.id::text WHERE e.created_at>=${start}::timestamptz ON CONFLICT DO NOTHING`;}
/** Read committed source records, never frontend activity. Repeated scans are harmless. */
export async function collectEmailEvents(){
 await ensureCredit();await ensureEmail();await ensureShipping();await ensureGrails();await ensureTickets();const db=inventoryDb();
 const start=(await db`SELECT value FROM ssc_email_config WHERE key='started_at'`)[0].value;
 const workflowStart=(await db`SELECT value FROM ssc_email_config WHERE key='workflow_v2_started_at'`)[0].value;
 await db.transaction(workflowEmailQueries(workflowStart));
 await db`INSERT INTO ssc_email_outbox(id,type,user_id,source) SELECT 'referral-reward:'||invoice_id,'referral_reward',referrer_id,jsonb_build_object('invoiceId',invoice_id) FROM ssc_referral_rewards WHERE reversed_at IS NULL AND created_at>=${workflowStart}::timestamptz ON CONFLICT DO NOTHING`;
 await db`INSERT INTO ssc_email_outbox(id,type,user_id,source)
 SELECT 'trade-submit:'||e.id,'trade_submitted',t.user_id,jsonb_build_object('tradeId',t.id) FROM ssc_trade_events e JOIN ssc_trades_v3 t ON t.id=e.trade_id WHERE e.action='submit' AND e.created_at>=${start}::timestamptz ON CONFLICT DO NOTHING`;
 await offerEmailQuery(start,workflowStart);
 await db`INSERT INTO ssc_email_outbox(id,type,user_id,source)
 SELECT 'trade-label:'||l.id,'trade_label',t.user_id,jsonb_build_object('tradeId',t.id,'labelId',l.id) FROM ssc_trade_labels l JOIN ssc_trades_v3 t ON t.id=l.trade_id WHERE l.direction='inbound' AND (l.data->>'provider'='shippo' OR (l.data->>'provider' IS NULL AND EXISTS(SELECT 1 FROM ssc_trade_events e WHERE e.trade_id=t.id AND e.action='label' AND e.data->>'id'=l.id::text))) AND (l.data->>'createdAt')::timestamptz>=${start}::timestamptz ON CONFLICT DO NOTHING`;
 await db`INSERT INTO ssc_email_outbox(id,type,user_id,source)
 SELECT 'trade-credit:'||c.id,'trade_credit',c.user_id,jsonb_build_object('tradeId',c.trade_id,'creditId',c.id) FROM ssc_trade_credit c WHERE c.status='posted' AND c.created_at>=${start}::timestamptz ON CONFLICT DO NOTHING`;
 await db`INSERT INTO ssc_email_outbox(id,type,user_id,source)
 SELECT 'order:'||c.session_id,'order_confirmed',c.user_id,jsonb_build_object('sessionId',c.session_id) FROM ssc_checkouts c WHERE c.status='paid' AND c.session_id IS NOT NULL AND c.created_at>=${start}::timestamptz ON CONFLICT DO NOTHING`;
 await db`INSERT INTO ssc_email_outbox(id,type,user_id,source)
 SELECT 'order-shipped:'||s.id,'order_shipped',s.user_id,jsonb_build_object('sessionId',s.session_id) FROM ssc_order_shipping s JOIN ssc_checkouts c ON c.id=s.checkout_id WHERE s.status='in_transit' AND c.status='paid' AND s.updated_at>=${start}::timestamptz ON CONFLICT DO NOTHING`;
 await db`INSERT INTO ssc_email_outbox(id,type,user_id,source) SELECT 'credit-refund:'||o.order_id,'order_refunded',o.user_id,jsonb_build_object('sessionId',o.order_id) FROM ssc_credit_orders o JOIN ssc_checkouts c ON c.id=o.checkout_id JOIN ssc_wallet_entries w ON w.id='refund-credit:'||o.order_id WHERE c.status='refunded' AND w.created_at>=${workflowStart}::timestamptz ON CONFLICT DO NOTHING`;
 // The Stripe event log recovers notifications even if immediate webhook enqueueing failed.
 try{await collectMemberMarketing();}catch{console.error('Member marketing collection deferred.');}
 const stripe=getStripe();const cursor=await db`SELECT value FROM ssc_email_config WHERE key='stripe_cursor'`;const since=cursor[0]?.value||start;
 const scanStarted=new Date().toISOString();
 for await(const event of stripe.events.list({created:{gte:Math.max(Math.floor(Date.parse(start)/1000),Math.floor(Date.parse(since)/1000)-600)},limit:100,types:['invoice.paid','invoice.payment_failed','customer.subscription.updated','customer.subscription.deleted','refund.created','refund.updated']}))await captureStripeEmail(event);
 await db`INSERT INTO ssc_email_config(key,value) VALUES('stripe_cursor',${scanStarted}) ON CONFLICT(key) DO UPDATE SET value=excluded.value`;
 const drops=await db`SELECT month,starts_at::text,ends_at::text FROM ssc_grail_drops WHERE starts_at<=now()+interval '7 days' AND (ends_at IS NULL OR ends_at>now()) AND starts_at>=now()-interval '1 day'`;
 for(const drop of drops){const days=(Date.parse(drop.starts_at)-Date.now())/86400000;const type:EmailType|undefined=days>=5&&days<=7?'grail_upcoming':days<=0?'grail_live':undefined;if(!type)continue;
  const recipients=await db`SELECT user_id FROM ssc_email_preferences WHERE grails`;
  for(const recipient of recipients)await enqueueEmail(`grail:${drop.month}:${createHash('sha256').update(drop.starts_at).digest('hex').slice(0,12)}:${type}:${recipient.user_id}`,type,recipient.user_id,{month:drop.month,startsAt:new Date(drop.starts_at).toISOString()});
 }
}
