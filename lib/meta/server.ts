import {measurementQa} from '../measurement-qa';
import {checkoutMeasurement} from '../checkout-measurement';
import {stripeMode} from '../stripe-mode';
import {createHash} from 'node:crypto';
import type Stripe from 'stripe';
import {currentUser} from '@clerk/nextjs/server';
import {inventoryDb} from '../inventory-db';
import {ensureAnalytics} from '../analytics-store';
import {visitCookie,visitUuid} from '../attribution';
import {analyticsExclusionCookie,adsOptOutCookie,cookiePresent,privacyBlocked,excludedProfile,purchaseDetails} from './core';
import {metaEnabled,metaPixelId} from './config';
import {getStripe} from '../stripe';
function cookieValue(header:string,name:string){return header.split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'';}
export function matchingContext(headers:Headers){
 const cookie=headers.get('cookie')||'',fbp=cookieValue(cookie,'_fbp'),fbc=cookieValue(cookie,'_fbc');
 const valid=(v:string)=>/^fb\.\d+\.\d{10,16}\.[a-zA-Z0-9._-]{1,300}$/.test(v);
 return {client_user_agent:(headers.get('user-agent')||'').slice(0,500),...(valid(fbp)?{fbp}:{}),...(valid(fbc)?{fbc}:{})};
}
/** Observe the verified server-created checkout, never a client-supplied price or payment. */
export async function observeCheckout(request:Request,session:Stripe.Checkout.Session){
 try{
  const cookie=request.headers.get('cookie')||'',qa=await measurementQa(request);
  if(privacyBlocked(request.headers)||!qa&&cookiePresent(cookie,analyticsExclusionCookie)||cookiePresent(cookie,adsOptOutCookie))return;
  const user=await currentUser();if(!user||!qa&&excludedProfile(user))return;
  const facts=checkoutMeasurement(session,user.id,stripeMode()==='live');if(!facts)return;
  const visit=cookieValue(cookie,visitCookie),id=visitUuid.test(visit)?visit:null;
  await ensureAnalytics();const db=inventoryDb(),context=matchingContext(request.headers);
  await db`INSERT INTO ssc_marketing_checkouts(session_id,user_id,visit_id,context,meta_allowed,checkout_kind,includes_membership,qa_run_id) VALUES(${session.id},${user.id},${id}::uuid,${JSON.stringify(context)}::jsonb,${metaEnabled()},${facts.kind},${facts.membership},${qa?.id||null}::uuid) ON CONFLICT DO NOTHING`;
  if(id)await db`INSERT INTO ssc_usage_events(session_id,event,path,intent) VALUES(${id}::uuid,'checkout_start',${facts.kind==='membership-v2'?'/join':'/checkout'},${facts.membership?'membership':'cards'}) ON CONFLICT DO NOTHING`;
  const matching=qa?{client_user_agent:context.client_user_agent,external_id:[createHash('sha256').update('measurement-qa:'+qa.id).digest('hex')]}:context;
  if(metaEnabled()&&(qa||context.fbp||context.fbc)){
   const event={event_name:'InitiateCheckout',event_id:facts.id,event_time:Math.floor(Date.now()/1000),action_source:'website',event_source_url:`https://www.slabsupply.co${facts.kind==='membership-v2'?'/join':'/checkout'}`,user_data:matching,custom_data:{currency:'USD',...(facts.value!==undefined?{value:facts.value}:{}),content_type:'product'}};
   await db`INSERT INTO ssc_meta_queue(event_id,event,qa_run_id,test_event_code) VALUES(${facts.id},${JSON.stringify(event)}::jsonb,${qa?.id||null}::uuid,${qa?.testCode||null}) ON CONFLICT DO NOTHING`;
  }
  return facts.id;
 }catch{/* Measurement cannot prevent checkout or alter its price. */}
}
export function conversionEvent(session:Parameters<typeof purchaseDetails>[0],userId:string,context:Record<string,unknown>,now=Date.now()){
 const details=purchaseDetails(session,userId,now);if(!details||!context.client_user_agent||!context.fbp&&!context.fbc)return null;
 return {event_name:'Purchase',event_id:createHash('sha256').update('ssc-purchase:'+session.id).digest('hex'),event_time:Math.floor(now/1000),action_source:'website',event_source_url:'https://www.slabsupply.co/checkout',user_data:context,custom_data:{value:details.value,currency:details.currency,content_type:details.content_type}};
}
export function registrationEvent(session:Parameters<typeof purchaseDetails>[0],userId:string,context:Record<string,unknown>,firstMembership:boolean,now=Date.now()){
 if(!firstMembership||!purchaseDetails(session,userId,now)?.membership)return null;
 const event=conversionEvent(session,userId,context,now);
 return event?{...event,event_name:'CompleteRegistration',event_id:event.event_id+'-membership',custom_data:{status:true}}:null;
}
// A card stock conflict/refund can leave its separately billed membership paid.
// This one persisted check feeds both the admin funnel and CompleteRegistration.
const positiveMembershipSql=(alias:string)=>`${alias}.payload->'metadata'->>'membership' IN ('founding-annual','annual','monthly') AND CASE WHEN ${alias}.payload->'metadata'->>'membership_cents' ~ '^[0-9]{1,9}$' AND coalesce(${alias}.payload->'metadata'->>'membership_discount_cents','0') ~ '^[0-9]{1,9}$' THEN (${alias}.payload->'metadata'->>'membership_cents')::integer>coalesce((${alias}.payload->'metadata'->>'membership_discount_cents')::integer,0) ELSE false END`;
export const firstMembershipUpdateSql=`UPDATE ssc_marketing_checkouts m SET paid_at=coalesce(m.paid_at,now()),first_membership=m.includes_membership AND EXISTS(SELECT 1 FROM ssc_checkouts current WHERE current.user_id=m.user_id AND current.session_id=m.session_id AND current.status IN ('paid','refunded','conflict') AND ${positiveMembershipSql('current')}) AND NOT EXISTS(SELECT 1 FROM ssc_checkouts prior WHERE prior.user_id=m.user_id AND prior.status IN ('paid','refunded','conflict') AND prior.session_id<>m.session_id AND ${positiveMembershipSql('prior')} AND prior.created_at<m.created_at) WHERE m.session_id=$1 RETURNING first_membership`;
export const paidCheckoutCaptureSql=`SELECT m.*,c.status FROM ssc_marketing_checkouts m JOIN ssc_checkouts c ON c.session_id=m.session_id AND c.user_id=m.user_id WHERE m.session_id=$1 AND (c.status='paid' OR (c.status IN ('refunded','conflict') AND m.includes_membership AND ${positiveMembershipSql('c')}))`;
export async function capturePaidCheckout(session:Stripe.Checkout.Session){
 if(!session.livemode||session.payment_status!=='paid'||session.status!=='complete')return;
 await ensureAnalytics();const db=inventoryDb();
 const row=(await db.query(paidCheckoutCaptureSql,[session.id]))[0];
 if(!row||!purchaseDetails(session,String(row.user_id)))return;
 // Paid visits are retained even if advertising matching is unavailable.
 const [paid]=await db.query(firstMembershipUpdateSql,[session.id]);
 if(row.qa_run_id||!row.meta_allowed||!metaEnabled())return;
 const event=conversionEvent(session,String(row.user_id),row.context);if(!event)return;
 await db`INSERT INTO ssc_meta_queue(event_id,event) VALUES(${event.event_id},${JSON.stringify(event)}::jsonb) ON CONFLICT DO NOTHING`;
 const registration=registrationEvent(session,String(row.user_id),row.context,paid?.first_membership===true);
 if(registration)await db`INSERT INTO ssc_meta_queue(event_id,event) VALUES(${registration.event_id},${JSON.stringify(registration)}::jsonb) ON CONFLICT DO NOTHING`;
}
export async function dispatchConversions(){
 if(!metaEnabled()||!process.env.META_CONVERSIONS_ACCESS_TOKEN)return {sent:0,configured:false};
 await ensureAnalytics();const db=inventoryDb();
 const rows=await db`WITH picked AS (SELECT event_id FROM ssc_meta_queue WHERE status IN ('pending','sending') AND next_attempt<=now() AND (lease_until IS NULL OR lease_until<now()) AND attempts<10 ORDER BY next_attempt LIMIT 20 FOR UPDATE SKIP LOCKED) UPDATE ssc_meta_queue q SET status='sending',lease_until=now()+interval '2 minutes',attempts=attempts+1 FROM picked WHERE q.event_id=picked.event_id RETURNING q.event_id,q.event,q.qa_run_id,q.test_event_code`;
 let sent=0;
 for(const row of rows){
  try{
   if(row.qa_run_id&&!row.test_event_code)throw Error('QA event requires a Meta test code');
   if(Number(row.event.event_time)<Date.now()/1000-6*86400){await db`UPDATE ssc_meta_queue SET status='expired',lease_until=NULL,error='Event expired' WHERE event_id=${row.event_id}`;continue;}
   const response=await fetch(`https://graph.facebook.com/v24.0/${metaPixelId}/events`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${process.env.META_CONVERSIONS_ACCESS_TOKEN}`},body:JSON.stringify({data:[row.event],...(row.test_event_code?{test_event_code:row.test_event_code}:{})}),signal:AbortSignal.timeout(12000)});
   const result=await response.json() as {events_received?:number;error?:{code?:number}};
   if(!response.ok||result.events_received!==1)throw Error(`Meta response ${response.status}, code ${result.error?.code||0}`);
   await db`UPDATE ssc_meta_queue SET status='sent',sent_at=now(),lease_until=NULL,error=NULL WHERE event_id=${row.event_id}`;sent++;
  }catch(error){await db`UPDATE ssc_meta_queue SET status='pending',next_attempt=now()+interval '15 minutes',lease_until=NULL,error=${error instanceof Error?error.message.slice(0,100):'Delivery requires retry'} WHERE event_id=${row.event_id}`;}
 }
 return {sent,configured:true};
}
export async function recoverConversions(){
 await ensureAnalytics();const db=inventoryDb();
 // Recover payments even when a webhook delivery or the customer's return was interrupted.
 const rows=await db.query(`SELECT m.session_id FROM ssc_marketing_checkouts m JOIN ssc_checkouts c ON c.session_id=m.session_id AND c.user_id=m.user_id WHERE (c.status='paid' OR (c.status IN ('refunded','conflict') AND m.includes_membership AND ${positiveMembershipSql('c')})) AND m.paid_at IS NULL AND m.created_at>now()-interval '1 day' LIMIT 30`);
 for(const row of rows)await capturePaidCheckout(await getStripe().checkout.sessions.retrieve(String(row.session_id)));
 return dispatchConversions();
}
