import type Stripe from 'stripe';
import type {InventoryCheckout} from './inventory-db';
import {validCampaignOfferMetadata} from './membership-campaign-core';

/** Failed payment may leave one incomplete subscription. Reuse its exact open quote, never create another. */
export function reusableIncompleteCampaign(input:{checkout:InventoryCheckout|undefined;session:Stripe.Checkout.Session;subscriptions:Stripe.Subscription[];userId:string;customerId:string;hash:string;priceId:string;phase:'test'|'live'}){
 const {checkout,session,subscriptions,userId,customerId,hash,priceId,phase}=input;
 if(!checkout||checkout.user_id!==userId||checkout.cart_hash!==hash||checkout.session_id!==session.id||checkout.payload.customer!==customerId||!['creating','open'].includes(checkout.status)||subscriptions.length!==1)return false;
 const metadata=session.metadata||{},sub=subscriptions[0],subscriptionId=typeof session.subscription==='string'?session.subscription:session.subscription?.id,subCustomer=typeof sub.customer==='string'?sub.customer:sub.customer.id;
 if(session.livemode!==(phase==='live')||session.mode!=='subscription'||session.status!=='open'||session.payment_status!=='unpaid'||session.customer!==customerId||session.client_reference_id!==userId||metadata.clerk_user_id!==userId||metadata.reservation_id!==checkout.id||metadata.membership!=='founding-annual'||metadata.phase!==phase||!validCampaignOfferMetadata(metadata))return false;
 if(sub.livemode!==(phase==='live')||sub.status!=='incomplete'||subCustomer!==customerId||sub.metadata.clerk_user_id!==userId||sub.metadata.membership!=='founding-annual'||sub.metadata.phase!==phase||!validCampaignOfferMetadata(sub.metadata)||!sub.items.data.some(item=>item.price.id===priceId&&item.price.recurring?.interval==='year'&&item.price.unit_amount===14900))return false;
 if(subscriptionId!==sub.id&&sub.metadata.reservation_id!==checkout.id)return false;
 if(!Object.entries(checkout.payload.metadata||{}).every(([key,value])=>metadata[key]===value))return false;
 const expected=Number(metadata.card_cents)+Number(metadata.membership_cents)-Number(metadata.credit_cents||0);
 return Number.isSafeInteger(expected)&&session.amount_subtotal===expected&&session.total_details?.amount_discount===6000;
}
