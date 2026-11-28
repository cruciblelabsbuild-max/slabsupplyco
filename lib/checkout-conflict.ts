import {matchesStripeMode} from "./stripe-mode";
import type Stripe from "stripe";
import {orderCharge} from "./stripe-charge";
/** Refund only the one-time card order. An accompanying annual membership stays active. */
export async function refundConflictingCards(stripe:Stripe,session:Stripe.Checkout.Session,checkoutId:string,amount:number,refundId?:string|null){
 if(!matchesStripeMode(session)||session.payment_status!=="paid"||session.status!=="complete"||session.currency!=="usd"||!Number.isSafeInteger(amount)||amount<1)throw Error("Conflict refund requires a verified paid card order.");
 const charge=await orderCharge(stripe,session);
 if(!charge||!matchesStripeMode(charge)||charge.currency!=="usd"||charge.amount<amount)throw Error("Conflict payment could not be verified.");
 let refund:Stripe.Refund|undefined=refundId?await stripe.refunds.retrieve(refundId):undefined;
 if(!refund){
  for await(const item of stripe.refunds.list({charge:charge.id,limit:100}))if(item.metadata?.ssc_checkout_conflict===checkoutId){refund=item;break;}
 }
 if(!refund){
  if(charge.refunded)return {id:null,status:"succeeded" as const};
  if(charge.amount-charge.amount_refunded<amount)throw Error("A prior partial refund needs review before refunding this card order.");
  refund=await stripe.refunds.create({charge:charge.id,amount,metadata:{ssc_checkout_conflict:checkoutId,session_id:session.id}},{idempotencyKey:`stock-conflict-${checkoutId}`});
 }
 const refundedCharge=typeof refund.charge==="string"?refund.charge:refund.charge?.id;
 if(refundedCharge!==charge.id||refund.amount!==amount||refund.metadata?.ssc_checkout_conflict!==checkoutId)throw Error("Conflict refund does not match this order.");
 if(refund.status==="failed"||refund.status==="canceled")throw Error("Automatic stock-conflict refund needs review.");
 return {id:refund.id,status:refund.status||"pending"};
}
