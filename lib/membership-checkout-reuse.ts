import type Stripe from 'stripe';
import type {InventoryCheckout} from './inventory-db';
import {membershipMetadataPlan,type MembershipPlan} from './membership-plan';

type ReuseInput={checkout:InventoryCheckout|undefined;session:Stripe.Checkout.Session;subscriptions:Stripe.Subscription[];userId:string;customerId:string;hash:string;priceId:string;phase:'test'|'live';plan:MembershipPlan;recurringCents:number;termsVersion:string};
const customerId=(value:string|{id:string}|null|undefined)=>typeof value==='string'?value:value?.id;
/** Failed payment retries reuse an exact owned quote for either billing interval. */
export function reusableIncompleteMembership(input:ReuseInput){
 const {checkout,session,subscriptions,userId,customerId:customer,hash,priceId,phase,plan,recurringCents,termsVersion}=input;
 if(!checkout||checkout.user_id!==userId||checkout.cart_hash!==hash||checkout.session_id!==session.id||checkout.payload.customer!==customer||!['creating','open'].includes(checkout.status)||subscriptions.length!==1)return false;
 const metadata=session.metadata||{},sub=subscriptions[0],subscriptionId=customerId(session.subscription),legacy=metadata.membership==='founding-annual'&&!metadata.membership_plan;
 if(session.livemode!==(phase==='live')||session.mode!=='subscription'||session.status!=='open'||session.payment_status!=='unpaid'||customerId(session.customer)!==customer||session.client_reference_id!==userId||metadata.clerk_user_id!==userId||metadata.reservation_id!==checkout.id||membershipMetadataPlan(metadata)!==plan||metadata.phase!==phase)return false;
 if(metadata.membership_price!==priceId||!legacy&&metadata.membership_terms_version!==termsVersion)return false;
 if(sub.livemode!==(phase==='live')||sub.status!=='incomplete'||customerId(sub.customer)!==customer||sub.metadata.clerk_user_id!==userId||membershipMetadataPlan(sub.metadata)!==plan||sub.metadata.phase!==phase)return false;
 if(!sub.items.data.some(item=>item.price.id===priceId&&item.price.recurring?.interval===(plan==='monthly'?'month':'year')&&item.price.unit_amount===recurringCents&&(item.price.recurring.interval_count===undefined||item.price.recurring.interval_count===1)&&(item.quantity===undefined||item.quantity===1)))return false;
 if(subscriptionId!==sub.id&&sub.metadata.reservation_id!==checkout.id)return false;
 if(!Object.entries(checkout.payload.metadata||{}).every(([key,value])=>metadata[key]===value))return false;
 const gross=Number(metadata.membership_cents),discount=Number(metadata.membership_discount_cents||0),expected=Number(metadata.card_cents)+gross-Number(metadata.credit_cents||0);
 return gross===recurringCents&&Number.isSafeInteger(discount)&&discount>=0&&discount<=gross&&Number.isSafeInteger(expected)&&session.amount_subtotal===expected&&(session.total_details?.amount_discount||0)===discount;
}
/** Replacement is allowed only after the old hosted checkout is expired and every invoice attempt is unpaid. */
export async function retireUnpaidMembershipSubscription(stripe:Stripe,input:{checkout:InventoryCheckout;session:Stripe.Checkout.Session;subscription:Stripe.Subscription;userId:string;customerId:string;phase:'test'|'live'}){
 const {checkout,session,subscription:sub,userId,customerId:customer,phase}=input,metadata=session.metadata||{};
 const linked=customerId(session.subscription)===sub.id||sub.metadata.reservation_id===checkout.id;
 if(session.status!=='expired'||session.payment_status!=='unpaid'||session.mode!=='subscription'||session.livemode!==(phase==='live')||customerId(session.customer)!==customer||session.client_reference_id!==userId||metadata.clerk_user_id!==userId||metadata.reservation_id!==checkout.id||!membershipMetadataPlan(metadata)||!linked)throw Error('Your previous membership checkout needs attention. Check your profile before trying again.');
 if(sub.livemode!==(phase==='live')||sub.status!=='incomplete'||customerId(sub.customer)!==customer||sub.metadata.clerk_user_id!==userId||!membershipMetadataPlan(sub.metadata)||sub.metadata.phase!==phase)throw Error('Your membership needs attention. Manage billing from your profile.');
 const expectedPrice=checkout.payload.metadata?.membership_price;
 if(!expectedPrice||!sub.items.data.some(item=>item.price.id===expectedPrice))throw Error('Membership billing identity could not be verified.');
 const invoiceId=customerId(sub.latest_invoice);if(!invoiceId)throw Error('Your previous membership checkout is still being reconciled. Try again shortly.');
 const verifyInvoice=(invoice:Stripe.Invoice)=>{if(invoice.livemode!==(phase==='live')||customerId(invoice.customer)!==customer||invoice.currency!=='usd'||invoice.status==='paid'||invoice.amount_paid>0)throw Error('Your previous membership payment needs attention. Check your profile before trying again.');};
 verifyInvoice(await stripe.invoices.retrieve(invoiceId));
 const attempts=await stripe.invoicePayments.list({invoice:invoiceId,limit:100});
 if(attempts.has_more)throw Error('Your previous membership payment is still being reconciled. Try again shortly.');
 for(const attempt of attempts.data){
  if(attempt.status==='paid'||(attempt.amount_paid||0)>0)throw Error('Your previous membership payment needs attention. Check your profile before trying again.');
  if(attempt.status==='canceled')continue;
  if(attempt.payment.type!=='payment_intent'||!attempt.payment.payment_intent)throw Error('Your previous membership payment is still being reconciled. Try again shortly.');
  const id=customerId(attempt.payment.payment_intent)!;let intent=await stripe.paymentIntents.retrieve(id);
  if(intent.livemode!==(phase==='live')||customerId(intent.customer)!==customer||!['requires_payment_method','requires_confirmation','requires_action','canceled'].includes(intent.status))throw Error('Your previous membership payment is still being processed. Try again shortly.');
  if(intent.status!=='canceled')intent=await stripe.paymentIntents.cancel(id,{cancellation_reason:'abandoned'},{idempotencyKey:`ssc-retire-${session.id}-${id}`});
  if(intent.status!=='canceled')throw Error('Your previous membership payment has not been canceled. Try again shortly.');
 }
 verifyInvoice(await stripe.invoices.retrieve(invoiceId));
 const current=await stripe.subscriptions.retrieve(sub.id);
 if(current.status==='canceled'||current.status==='incomplete_expired')return;
 if(current.status!=='incomplete'||current.livemode!==(phase==='live')||customerId(current.customer)!==customer||current.metadata.clerk_user_id!==userId||!membershipMetadataPlan(current.metadata))throw Error('Your previous membership payment needs attention. Check your profile before trying again.');
 const canceled=await stripe.subscriptions.cancel(sub.id,{invoice_now:false,prorate:false},{idempotencyKey:`ssc-retire-${session.id}-${sub.id}`});
 if(canceled.status!=='canceled')throw Error('Your previous membership checkout has not been canceled. Try again shortly.');
}
