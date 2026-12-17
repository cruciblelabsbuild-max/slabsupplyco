import {isMembershipMetadata,membershipMetadataPlan} from '../membership-plan';
import {verifiedMembershipItem} from '../membership-subscription-core';
import {availableFeaturedDeal} from './marketing';
import {memberReferral} from '../referrals';
import {campaignOccurrence} from './cadence';
import {getCreditOrder,validCreditOrderId} from "../credit-orders";
import {matchesStripeMode,stripeMode} from "../stripe-mode";
import {clerkClient} from '@clerk/nextjs/server';
import {getStripe} from '../stripe';
import {inventoryDb} from '../inventory-db';
import {bagOrderFromSession,cardOrderFromSession,orderCharge} from '../member-orders';
import {getTrade,tradeCreditBalance} from '../trades/store';
import {membershipPeriod} from '../membership-period';
import {membershipForUser} from '../member-subscription';
import {confirmedGrailDrop} from '../grail-data';
import {grailDateLabel} from '../grail-presentation';
import {completeAddress,profileAddress} from '../shipping/config';
import {visibleShippingDocument} from '../shipping/mode';
import {emailPreference} from './store';
import {emailOrigin,promotional,type EmailType,type EmailContent} from './templates';
export class SkipEmail extends Error {}
const date=(seconds:number)=>new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'America/New_York'}).format(new Date(seconds*1000));
function skip(message:string):never{throw new SkipEmail(message);}
export const emailContentDependencies={user:async(id:string)=>(await clerkClient()).users.getUser(id),stripe:getStripe,db:inventoryDb,trade:getTrade,balance:tradeCreditBalance,membership:membershipForUser,drop:confirmedGrailDrop,preference:emailPreference,deal:availableFeaturedDeal,referral:memberReferral};
export async function buildEmailContent(type:EmailType,userId:string,source:Record<string,string>,deps=emailContentDependencies):Promise<{to:string;data:EmailContent;replyTo?:string;attachments?:Array<{filename:string;content:string}>}>{
 if(type==='contact_received'||type==='contact_team'){
  if(!/^contact:[0-9a-f-]{36}$/i.test(userId)||source.noteId!==userId.slice(8))skip('Invalid contact notification.');
  const note=(await deps.db()`SELECT id,first_name,email,message,consent FROM ssc_site_notes WHERE id=${source.noteId}::uuid`)[0];
  if(!note?.consent)skip('Contact consent missing.');
  const hello=process.env.EMAIL_HELLO||'hello@slabsupply.co';
  return {to:type==='contact_received'?note.email:hello,...(type==='contact_team'?{replyTo:note.email}:{}),data:{name:note.first_name,ctaUrl:emailOrigin()+'/',...(type==='contact_team'?{noteText:note.message,memberEmail:note.email,reference:'NOTE-'+String(note.id).slice(0,8).toUpperCase()}: {})}};
 }
 const user=await deps.user(userId);
 const email=user.emailAddresses.find(e=>e.id===user.primaryEmailAddressId&&e.verification?.status==='verified')?.emailAddress;
 if(!email)skip('No verified recipient.');const name=user.firstName||user.fullName||'Member';
 const origin=emailOrigin(),data:EmailContent={name,ctaUrl:origin+'/account'};
 if(promotional(type)){
  if(!await deps.preference(userId,type==='referral_reminder'?'referrals':type==='member_deal_feature'?'member_deals':'grails'))skip('Promotional email opted out.');
  const membership=await deps.membership(userId);if(membership.state==='unavailable')throw Error('Membership verification unavailable.');if(membership.state!=='active-test')skip('Paid membership not active.');
  if(type==='referral_reminder'||type==='member_deal_feature'){
   const joined=(await deps.db()`SELECT min(confirmed_at)::text AS joined_at FROM ssc_membership_activation WHERE user_id=${userId}`)[0]?.joined_at;
   const started=(await deps.db()`SELECT value FROM ssc_email_config WHERE key='member_marketing_started_at'`)[0]?.value;
   const occurrence=joined&&started?campaignOccurrence(type,new Date(joined).toISOString(),started):null;
   if(!occurrence||occurrence.dueAt!==source.dueAt||occurrence.expiresAt!==source.expiresAt)skip('Outside member campaign window.');
   if(type==='referral_reminder'){
    const referral=await deps.referral(userId);if(referral.code!==source.code)skip('Referral code changed.');
    data.referralCode=referral.code;data.inviteUrl=origin+'/join?ref='+encodeURIComponent(referral.code);data.ctaUrl=origin+'/account/profile#membership';
   }else{
    const card=await deps.deal(source.productSlug);if(!card)skip('Featured card is unavailable.');
    const purchased=await deps.db()`SELECT 1 FROM ssc_checkouts c JOIN ssc_catalog_units u ON u.slug=ANY(c.slugs) WHERE c.user_id=${userId} AND c.status='paid' AND u.product_slug=${source.productSlug} LIMIT 1`;if(purchased.length)skip('Featured card already purchased.');
    data.cards=[{name:card.name,grade:card.grade,image:'/api/email/card-image?slug='+encodeURIComponent(card.slug),paidCents:Math.round(card.member*100),retailCents:Math.round(card.retail*100)}];data.collectorNote=card.description;
    data.ctaLabel='Buy '+card.name;data.ctaUrl=origin+'/checkout?card='+encodeURIComponent(card.unitSlug);data.secondaryCtaUrl=origin+'/shop';data.secondaryCtaLabel='Explore member deals';
   }
  }else{
  const drop=await deps.drop(source.month);if(!drop||drop.preview_only||!drop.starts_at||drop.month!==source.month||drop.starts_at!==source.startsAt)skip('Drop is not confirmed.');
  const days=(Date.parse(drop.starts_at!)-Date.now())/86400000;
  if(type==='grail_upcoming'&&(days<5||days>7)||type==='grail_live'&&(days>0||drop.ends_at&&Date.parse(drop.ends_at)<=Date.now()))skip('Outside announcement window.');
  const cards=drop.cards.filter(c=>c.stock==='available');if(!cards.length)skip('No confirmed available inventory.');
  // A member who already purchased any confirmed card from this month receives no further purchase prompt.
  const purchased=await deps.db()`SELECT 1 FROM ssc_checkouts c WHERE c.user_id=${userId} AND c.status='paid' AND c.slugs && ${drop.cards.map(c=>c.slug)}::text[] LIMIT 1`;if(purchased.length)skip('Monthly grail already purchased.');
  data.cards=cards.map(c=>({name:c.name,grade:c.grade,image:c.image,paidCents:Math.round(c.member*100),retailCents:Math.round(c.retail*100)}));data.date=grailDateLabel(drop.starts_at!);data.ctaUrl=origin+'/drops';
  }
 }else if(type==='referral_reward'){
  const reward=(await deps.db()`SELECT amount_cents FROM ssc_referral_rewards WHERE invoice_id=${source.invoiceId} AND referrer_id=${userId} AND reversed_at IS NULL AND EXISTS(SELECT 1 FROM ssc_wallet_entries w WHERE w.id='referral:'||invoice_id AND w.user_id=referrer_id AND w.amount_cents=3000)`)[0];if(!reward||Number(reward.amount_cents)!==3000)skip('Referral credit is not posted.');data.amountCents=3000;data.balanceCents=await deps.balance(userId);data.ctaUrl=origin+'/account';
 }else if(type==='member_ticket_requested'){
  const ticket=(await deps.db()`SELECT event_label,delivered_at FROM ssc_member_tickets WHERE id=${source.ticketId}::uuid AND user_id=${userId}`)[0];
  if(!ticket||ticket.delivered_at)skip('Ticket request missing or already delivered.');data.ticketEvent=ticket.event_label;data.ctaUrl=origin+'/account/profile#membership';
 }else if(type==='member_ticket_ready'){
  const ticket=(await deps.db()`SELECT holder_name,event_label,encode(file_data,'base64') AS content FROM ssc_member_tickets WHERE id=${source.ticketId}::uuid AND user_id=${userId} AND delivered_at IS NOT NULL`)[0];
  if(!ticket?.content)skip('No delivered ticket owned by this member.');
  data.ticketEvent=ticket.event_label;data.ctaUrl=origin+'/account/profile#membership';
  return {to:email!,data,attachments:[{filename:'collect-a-con-ticket.pdf',content:ticket.content}]};
 }else if(type.startsWith('trade_')){
  const trade=await deps.trade(source.tradeId,userId);data.reference=trade.reference;data.ctaUrl=`${origin}/trade-ins?view=trades&trade=${trade.id}`;
  if(type==='trade_submitted'){if(trade.state==='draft')skip('Trade not submitted.');}
  if(type==='trade_offer'||type==='trade_revised_offer'){
   const offer=trade.offers.find(o=>o.id===source.offerId);if(!offer||trade.currentOfferId!==offer.id||!['offer_ready','revised_offer'].includes(trade.state)||offer.expiresAt&&Date.parse(offer.expiresAt)<Date.now())skip('Offer no longer actionable.');if(type==='trade_revised_offer'&&offer!.kind!=='inspection'&&!(offer!.version>1))skip('Not a revised offer.');data.amountCents=offer!.creditCents;
  }
  if(['trade_more_info','trade_received','trade_declined','trade_return_started'].includes(type)){
   const event=trade.events.find(e=>String(e.id)===source.eventId);
   if(!event)skip('Trade action is not recorded.');
   if(type==='trade_more_info'&&(trade.state!=='more_info'||event!.action!=='request_info'||trade.events.filter(e=>e.action==='request_info').at(-1)?.id!==event!.id))skip('Information request already resolved or replaced.');
   if(type==='trade_received'&&!(await deps.db()`SELECT id FROM ssc_trade_events WHERE id=${source.eventId}::bigint AND trade_id=${trade.id}::uuid AND action='stage' AND data->>'state'='received'`).length)skip('No recorded trade receipt.');
   if(type==='trade_received'&&(event!.action!=='stage'||!['received','inspecting','ready_credit','revised_offer'].includes(trade.state)))skip('Receipt is not current.');
   if(type==='trade_declined'&&(trade.state!=='declined'||event!.action!=='decline'))skip('Trade is not declined by the desk.');
   if(type==='trade_return_started'&&(!['return_requested','return_label'].includes(trade.state)||!['inspection_decline','decline_offer'].includes(event!.action)))skip('Return decision is not current.');
  }
  if(type==='trade_address_needed'){
   const job=(await deps.db()`SELECT address FROM ssc_trade_shipping WHERE id=${source.shipmentId}::uuid AND trade_id=${trade.id}::uuid AND offer_id=${trade.currentOfferId}::uuid AND reason_code='address' AND approved_at IS NOT NULL`)[0];
   if(!job||completeAddress(job.address)||profileAddress(user.privateMetadata?.memberProfile)||!trade.acceptedOfferId||!['awaiting_label','return_requested'].includes(trade.state))skip('No outstanding return address action.');data.ctaUrl=origin+'/account/profile#shipping';
  }
  if(type==='trade_return_shipped'||type==='trade_return_delivered'){
   const job=(await deps.db()`SELECT s.provider_result FROM ssc_trade_shipping s WHERE s.id=${source.shipmentId}::uuid AND s.trade_id=${trade.id}::uuid AND s.direction='return' AND s.approved_at IS NOT NULL AND s.status IN ('in_transit','delivered') AND EXISTS(SELECT 1 FROM ssc_trade_tracking tr WHERE tr.shipment_id=s.id AND tr.data->>'code'=ANY(${type==='trade_return_delivered'?['D']:['I','D']}::text[]))`)[0];
   const label=trade.labels.find(l=>l.direction==='return'&&l.provider==='shippo'&&visibleShippingDocument(l)&&job?.provider_result?.trackingNumbers?.includes(l.tracking));
   if(!job||!label||trade.state!==(type==='trade_return_delivered'?'returned':'return_shipped'))skip('Return carrier handoff not confirmed.');data.carrier=label!.carrier;data.tracking=label!.tracking;
  }
  if(type==='trade_label'){
   const label=trade.labels.find(l=>l.id===source.labelId&&l.direction==='inbound'&&(!l.provider||l.provider==='shippo')&&visibleShippingDocument(l));if(!label||!trade.acceptedOfferId)skip('No verified shipping label.');
   const job=label!.provider==='shippo'?await deps.db()`SELECT id FROM ssc_trade_shipping WHERE trade_id=${trade.id}::uuid AND offer_id=${trade.acceptedOfferId}::uuid AND direction='inbound' AND approved_at IS NOT NULL AND status IN ('label_created','in_transit','delivered')`:await deps.db()`SELECT e.id FROM ssc_trade_events e JOIN ssc_trade_files f ON f.id=${label!.fileId}::uuid AND f.trade_id=e.trade_id WHERE e.trade_id=${trade.id}::uuid AND e.action='label' AND e.data->>'id'=${label!.id} AND e.data->>'offerId'=${trade.acceptedOfferId} AND f.mime='application/pdf' AND f.size>0`;
   if(!job.length)skip('Shipping is not approved and created.');data.carrier=label!.carrier;data.tracking=label!.tracking;data.ctaUrl=`${origin}/api/trades/${trade.id}/files/${label!.fileId}`;
  }
  if(type==='trade_credit'){
   const credit=(await deps.db()`SELECT amount_cents FROM ssc_trade_credit WHERE id=${source.creditId}::uuid AND user_id=${userId} AND trade_id=${trade.id}::uuid AND status='posted' AND currency='usd'`)[0];
   if(!credit||trade.state!=='credit_issued'||trade.creditTransactionId!==source.creditId)skip('Credit not posted.');data.amountCents=Number(credit.amount_cents);data.balanceCents=await deps.balance(userId);data.ctaUrl=origin+'/account';
  }
 }else if(type.startsWith('order_')&&validCreditOrderId(source.sessionId)){
  const {order,checkoutId}=await getCreditOrder(source.sessionId,userId);
  const entry=(await deps.db()`SELECT amount_cents FROM ssc_wallet_entries WHERE id=${'spend:'+checkoutId} AND user_id=${userId} AND amount_cents=${-order.cardCents}`)[0];if(!entry)skip('Credit payment is not recorded.');
  if(type==='order_refunded'){
   const restored=(await deps.db()`SELECT amount_cents FROM ssc_wallet_entries WHERE id=${'refund-credit:'+order.id} AND user_id=${userId}`)[0];
   if(order.status!=='refunded'||!restored||Number(restored.amount_cents)!==order.creditUsedCents)skip('Credit refund is not recorded.');data.creditOnlyRefund=true;data.creditReturnedCents=Number(restored.amount_cents);
  }else{
   if(order.status!=='paid')skip('Credit order was refunded.');data.cards=order.items.map(c=>({name:c.name,grade:c.grade,image:c.image,paidCents:c.cardCents}));data.creditUsedCents=order.creditUsedCents;data.totalCents=0;
   if(type==='order_shipped'||type==='order_delivered'){const shipping=(await deps.db()`SELECT status,provider_result,tracking FROM ssc_order_shipping WHERE session_id=${order.id} AND user_id=${userId}`)[0];if(!shipping||shipping.status!==(type==='order_shipped'?'in_transit':'delivered')||!shipping.tracking.some((e:{code:string})=>(type==='order_delivered'?['D']:['I','D']).includes(e.code)))skip('Carrier movement not confirmed.');data.carrier=shipping.provider_result.carrier;data.tracking=shipping.provider_result.trackingNumbers[0];}
  }
  data.reference=order.id.slice(-12).toUpperCase();data.ctaUrl=origin+'/account/orders?session_id='+order.id;
 }else if(type.startsWith('order_')){
  const stripe=deps.stripe(),session=await stripe.checkout.sessions.retrieve(source.sessionId);let order=cardOrderFromSession(session,userId);
  if(session.metadata?.kind==='bag-order-v2')order=bagOrderFromSession(session,(await stripe.checkout.sessions.listLineItems(session.id,{limit:100,expand:['data.price.product']})).data,userId);
  if(!order)skip('No verified paid order.');
  const charge=await orderCharge(stripe,session);if(!charge?.paid||(type!=='order_refunded'&&charge.amount_refunded))skip('Order charge not paid or refunded.');
  const inventory=type==='order_refunded'?await deps.db()`SELECT id,status FROM ssc_checkouts WHERE session_id=${session.id} AND user_id=${userId} AND status IN ('paid','conflict','refunded')`:await deps.db()`SELECT c.id FROM ssc_checkouts c WHERE session_id=${session.id} AND user_id=${userId} AND status='paid' AND NOT EXISTS(SELECT 1 FROM unnest(c.slugs) AS required(slug) WHERE NOT EXISTS(SELECT 1 FROM ssc_inventory i WHERE i.slug=required.slug AND i.status='sold' AND i.sold_session=c.session_id))`;
  if(!inventory.length)skip('Paid inventory not committed.');
  data.reference=order!.id.slice(-12).toUpperCase();data.cards=order!.items.map(c=>({name:c.name,grade:c.grade,image:c.image,paidCents:c.cardCents}));data.totalCents=order!.totalCents;data.membershipCents=order!.membershipCents;data.membershipPlan=membershipMetadataPlan(session.metadata)||undefined;
  // The verified payment snapshot preserves the actual credit tender separately from cash.
  data.creditUsedCents=order!.creditUsedCents||0;const s=order!.shipping;data.shipping=s?[s.name,s.address?.line1,s.address?.line2,s.address?.city,s.address?.state,s.address?.postal_code].filter(Boolean).join(', '):undefined;data.ctaUrl=`${origin}/account/orders?session_id=${session.id}`;
  if(type==='order_refunded'){
   const refund=await stripe.refunds.retrieve(source.refundId),chargeId=typeof refund.charge==='string'?refund.charge:refund.charge?.id;
   if(!matchesStripeMode(charge!)||refund.status!=='succeeded'||refund.currency!=='usd'||refund.amount<1||chargeId!==charge!.id||charge!.amount_refunded<refund.amount)skip('Refund is not confirmed for this order.');
   const restored=(await deps.db()`SELECT amount_cents FROM ssc_wallet_entries WHERE id=${'refund-credit:'+session.id} AND user_id=${userId}`)[0];data.creditReturnedCents=restored?Number(restored.amount_cents):undefined;data.amountCents=refund.amount;data.inventoryConflict=['conflict','refunded'].includes(inventory[0].status)&&refund.metadata?.ssc_checkout_conflict===inventory[0].id&&refund.metadata?.session_id===session.id&&refund.amount===order!.items.reduce((sum,item)=>sum+item.cardCents,0)-(order!.creditUsedCents||0);data.cards=undefined;data.membershipCents=undefined;data.shipping=undefined;
  }
  if(type==='order_shipped'||type==='order_delivered'){
   const shipping=(await deps.db()`SELECT status,provider_result,tracking FROM ssc_order_shipping WHERE session_id=${session.id} AND user_id=${userId} AND status IN ('in_transit','delivered')`)[0];
   if(!shipping||shipping.status!==(type==='order_delivered'?'delivered':'in_transit')||!shipping.tracking.some((e:{code:string})=>(type==='order_delivered'?['D']:['I','D']).includes(e.code)))skip('Carrier handoff not confirmed.');
   data.carrier=shipping.provider_result.carrier;data.tracking=shipping.provider_result.trackingNumbers[0];if(type==='order_shipped')data.ctaUrl=shipping.provider_result.trackingUrl||data.ctaUrl;
  }
 }else{
  const stripe=deps.stripe();let subscription;
  if(['membership_confirmed','admin_member_joined','membership_renewed','membership_payment_failed'].includes(type)){
   const invoice=await stripe.invoices.retrieve(source.invoiceId),sub=invoice.parent?.subscription_details?.subscription;
   if(!matchesStripeMode(invoice)||!sub)skip('Membership invoice unavailable.');
   subscription=await stripe.subscriptions.retrieve(typeof sub==='string'?sub:sub.id);
   if(type==='membership_payment_failed'){
    if(invoice.status!=='open'||invoice.amount_remaining<1||!['active','past_due','unpaid','incomplete'].includes(subscription.status))skip('Payment is no longer outstanding.');data.amountCents=invoice.amount_remaining;
   }else{
    if(invoice.status!=='paid'||invoice.amount_paid<=0||invoice.billing_reason!==(['membership_confirmed','admin_member_joined'].includes(type)?'subscription_create':'subscription_cycle'))skip('Paid membership invoice not verified.');
    if(subscription.status!=='active')skip('Membership not active.');data.amountCents=invoice.amount_paid;
    // An initial invoice may include cards. Never label its entire total as membership.
    if(type==='membership_confirmed'||type==='admin_member_joined'){const initial=Number(subscription.metadata.initial_membership_cents);if(Number.isSafeInteger(initial)&&initial>0&&initial<=invoice.amount_paid)data.membershipCents=initial;}
    else data.membershipCents=invoice.amount_paid;
   }
   if(type==='admin_member_joined'){
    if(stripeMode()!=='live'||!data.membershipCents)skip('Live paid signup required for an internal alert.');
    const id=typeof subscription.customer==='string'?subscription.customer:subscription.customer.id;
    const customer=await stripe.customers.retrieve(id);
    const invoiceCustomer=typeof invoice.customer==='string'?invoice.customer:invoice.customer?.id;
    if(customer.deleted||!matchesStripeMode(customer)||invoiceCustomer!==customer.id||customer.metadata.clerk_user_id!==userId)skip('Signup customer ownership mismatch.');
    data.name=customer.name||user.fullName||name;data.memberEmail=email;data.date=date(invoice.status_transitions.paid_at||invoice.created);
   }
  }else{subscription=await stripe.subscriptions.retrieve(source.subscriptionId);const invoices=await stripe.invoices.list({subscription:subscription.id,status:'paid',limit:100});if(!invoices.data.some(i=>i.amount_paid>0))skip('No paid membership to cancel.');}
  if(!matchesStripeMode(subscription))skip('Membership mode mismatch.');
  if(type==='membership_ended'&&subscription.status!=='canceled')skip('Membership has not ended.');
  if(subscription.metadata.clerk_user_id!==userId||!isMembershipMetadata(subscription.metadata))skip('Membership ownership mismatch.');
  const verified=verifiedMembershipItem(subscription);if(!verified)skip('Membership price is not recognized.');data.membershipPlan=verified.plan;data.recurringCents=verified.recurringCents;
  const period=membershipPeriod(subscription);if(type==='membership_cancelled'&&!subscription.cancel_at&&!subscription.cancel_at_period_end&&subscription.status!=='canceled')skip('Cancellation reversed.');
  const end=type==='membership_cancelled'&&subscription.status==='canceled'?subscription.ended_at:period.activeUntil;if(end&&end*1000>Date.now())data.endDate=date(end);if(['membership_confirmed','admin_member_joined','membership_renewed'].includes(type)&&period.activeUntil)data.endDate=date(period.activeUntil);data.ctaUrl=origin+'/account/profile#membership';
  if(type==='membership_confirmed')data.ctaUrl=origin+'/shop';
 }
 if(type==='admin_member_joined'){data.ctaUrl=origin+'/trade-admin/members';return {to:process.env.EMAIL_HELLO||'hello@slabsupply.co',data};}
 return {to:email!,data};
}
