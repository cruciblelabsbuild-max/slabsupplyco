import {matchesStripeMode,matchesStripePhase,stripeCustomerField} from "./stripe-mode";
import {inventoryDb} from "./inventory-db";
import {validProductImage} from "./product-media";
import {paidMembershipCents} from "./membership-offer";
import {orderFulfillment} from "./shipping/order-view";
import { cache } from "react";
import { clerkClient } from "@clerk/nextjs/server";
import type Stripe from "stripe";
import {reconcileCheckout} from "./inventory";
import {orderCharge} from "./stripe-charge";
export {orderCharge} from "./stripe-charge";
import { getStripe } from "./stripe";
export type OrderCard={originalMemberCents?:number;extraDiscountCents?:number;slug:string;name:string;grade:string;image:string;cardCents:number;retailCents:number};
export type CardOrder = {
  creditUsedCents?:number;memberName?:string;email?:string;physicalCount?:number;
  stockConflict?:"refund-pending"|"refunded";
  fulfillment?:Awaited<ReturnType<typeof orderFulfillment>>;
  items:OrderCard[];
  id:string; created:number; name:string; grade:string; slug:string; image:string;
  cardCents:number; retailCents:number; membershipCents:number; totalCents:number;
  status:"paid"|"refunded"|"partially-refunded";
  shipping:Stripe.Checkout.Session.CollectedInformation.ShippingDetails|null;
};
export function cardOrderFromSession(session:Stripe.Checkout.Session,userId:string):CardOrder|null {
  const data=session.metadata;
  if(paidMembershipCents(session)===null)return null;
  if(!matchesStripeMode(session) || session.status!=="complete" || session.payment_status!=="paid" || session.currency!=="usd" || data?.kind!=="card-order-v1" || !matchesStripePhase(data.phase) || data.clerk_user_id!==userId || session.client_reference_id!==userId)return null;
  const cardCents=Number(data.card_cents),retailCents=Number(data.retail_cents),membershipCents=Number(data.membership_cents);
  if(![cardCents,retailCents,membershipCents].every(n=>Number.isSafeInteger(n)&&n>=0) || !cardCents || session.amount_subtotal!==cardCents+membershipCents || !data.card_name || !/^(?:selection|launch|inventory)-[a-z0-9-]+$/.test(data.card_slug) || !validProductImage(data.card_image))return null;
  return {items:[{slug:data.card_slug,name:data.card_name,grade:data.card_grade,image:data.card_image,cardCents,retailCents}],id:session.id,created:session.created,name:data.card_name,grade:data.card_grade,slug:data.card_slug,image:data.card_image,cardCents,retailCents,membershipCents:paidMembershipCents(session)!,totalCents:session.amount_total??cardCents+membershipCents,status:"paid",shipping:session.collected_information?.shipping_details??null};
}
export const ordersForUser=cache(async(userId:string):Promise<CardOrder[]|null>=>{
  try {
    const creditOrders=await (await import('./credit-orders')).creditOrdersForUser(userId);
    const user=await(await clerkClient()).users.getUser(userId);
    const customerId=user.privateMetadata[stripeCustomerField()];
    if(typeof customerId!=="string")return creditOrders;
    const stripe=getStripe();
    const customer=await stripe.customers.retrieve(customerId);
    if(customer.deleted || !matchesStripeMode(customer) || customer.metadata.clerk_user_id!==userId)throw new Error("Order identity unavailable.");
    const orders:CardOrder[]=[...creditOrders];
    for await(const session of stripe.checkout.sessions.list({customer:customerId,status:"complete",limit:100})){
      let order=cardOrderFromSession(session,userId);
      if(session.metadata?.kind==="bag-order-v2"&&session.metadata.clerk_user_id===userId){
       const lines=await stripe.checkout.sessions.listLineItems(session.id,{limit:100,expand:["data.price.product"]});
       order=bagOrderFromSession(session,lines.data,userId);
       if(order){
        let failed:unknown;try{await reconcileCheckout(session);}catch(error){failed=error;}
        const state=(await inventoryDb()`SELECT status FROM ssc_checkouts WHERE session_id=${session.id}`)[0]?.status;
        if(state==="conflict"||state==="refunded")order.stockConflict=state==="refunded"?"refunded":"refund-pending";
        else if(failed)throw failed;
       }
      }
      if(!order)continue;
      const charge=await orderCharge(stripe,session);
      if(charge?.refunded)order.status="refunded";
      else if(charge?.amount_refunded)order.status="partially-refunded";
      try{order.fulfillment=await orderFulfillment(session.id,userId);}catch{/* Shipping never hides a paid purchase. */}
      orders.push(order);
    }
    return orders.sort((a,b)=>b.created-a.created);
  } catch {return null;}
});
export const orderSavings=(orders:CardOrder[]|null)=>orders===null?null:orders.reduce((total,order)=>total+(order.status==="paid"&&!order.stockConflict?Math.max(0,order.retailCents-order.cardCents):0),0);

export function bagOrderFromSession(session:Stripe.Checkout.Session,lines:Stripe.LineItem[],userId:string):CardOrder|null{
 const data=session.metadata;
  if(paidMembershipCents(session)===null)return null;
 if(!matchesStripeMode(session)||session.status!=="complete"||session.payment_status!=="paid"||session.currency!=="usd"||data?.kind!=="bag-order-v2"||!matchesStripePhase(data.phase)||data.clerk_user_id!==userId||session.client_reference_id!==userId)return null;
 const items:OrderCard[]=[];
 for(const line of lines){
  const product=line.price?.product;
  if(!product||typeof product==="string"||product.deleted||!product.metadata.card_slug)continue;
  const info=product.metadata,credit=Number(info.credit_cents||0),cardCents=line.amount_subtotal+credit,retailCents=Number(info.retail_cents);
  if(!Number.isSafeInteger(credit)||credit<0||credit>cardCents)return null;
  if(line.quantity!==1||line.price?.recurring||!/^(?:selection|launch|inventory)-[a-z0-9-]+$/.test(info.card_slug)||!validProductImage(info.card_image)||!Number.isSafeInteger(retailCents)||retailCents<0||cardCents<=0)return null;
  if(info.original_member_cents){const original=Number(info.original_member_cents),extra=Number(info.extra_discount_cents||0),promo=Number(info.card_discount_cents||0),final=Number(info.final_card_cents);if(![original,extra,promo,final].every(Number.isSafeInteger)||original<cardCents||extra<0||extra>Math.floor(original*5/100)||promo<0||original-extra-promo!==cardCents||final!==cardCents)return null;}
  items.push({...(/^[0-9]+$/.test(info.original_member_cents||"")?{originalMemberCents:Number(info.original_member_cents),extraDiscountCents:Number(info.extra_discount_cents||0)}:{}),slug:info.card_slug,name:product.name.replace(` · ${info.card_grade}`,""),grade:info.card_grade,image:info.card_image,cardCents,retailCents});
 }
 const cardCents=items.reduce((sum,item)=>sum+item.cardCents,0),retailCents=items.reduce((sum,item)=>sum+item.retailCents,0),membershipCents=Number(data.membership_cents);
 if(!items.length||items.length!==Number(data.card_count)||new Set(items.map(item=>item.slug)).size!==items.length||cardCents!==Number(data.card_cents)||retailCents!==Number(data.retail_cents)||!Number.isSafeInteger(membershipCents)||membershipCents<0||session.amount_subtotal!==cardCents+membershipCents-Number(data.credit_cents||0))return null;
 const creditUsedCents=Number(data.credit_cents||0);if(!Number.isSafeInteger(creditUsedCents)||creditUsedCents<0||creditUsedCents>cardCents||creditUsedCents!==lines.reduce((sum,line)=>{const p=line.price?.product;return sum+(p&&typeof p!=='string'&&!p.deleted?Number(p.metadata.credit_cents||0):0);},0))return null;
 return {items,creditUsedCents,id:session.id,created:session.created,name:items[0].name,slug:items[0].slug,grade:items[0].grade,image:items[0].image,cardCents,retailCents,membershipCents:paidMembershipCents(session)!,totalCents:session.amount_total??session.amount_subtotal,status:"paid",shipping:session.collected_information?.shipping_details??null};
}
