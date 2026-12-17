import type Stripe from 'stripe';
import {clerkClient} from '@clerk/nextjs/server';
import {inventoryDb} from './inventory-db';
import {ensureCardOffers} from './card-offers';
import {membershipCampaignSchema} from '../db/membership-campaign/schema';
import {membershipForUser} from './member-subscription';
import {getStripe} from './stripe';
import {matchesStripeMode,stripeCustomerField,stripeMode} from './stripe-mode';
import {scannerMembershipOffer,scannerMembershipOfferActive,isMembershipMetadata} from './membership-plan';
import {paidMembershipCents} from './membership-offer';
import {campaignOfferMetadata,MembershipOfferError,scannerMembershipQuote,priorPaidMembershipInvoice} from './membership-campaign-core';
let ready:Promise<void>|undefined;
export function ensureMembershipCampaign(){return ready||=(async()=>{await ensureCardOffers();const db=inventoryDb();await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-membership-campaign-schema',0))`,...membershipCampaignSchema.split('-- statement').map(statement=>db.query(statement))]);})().catch(error=>{ready=undefined;throw error;});}

/** Canceling or refunding a prior paid membership does not make an account new again. */
export async function assertFirstPaidMembership(userId:string,stripe=getStripe(),knownCustomerId?:string){
 if(!/^user_[A-Za-z0-9]+$/.test(userId))throw new MembershipOfferError('Sign in to check this membership offer.');
 const membership=await membershipForUser(userId);
 if(membership.state==='active-test')throw new MembershipOfferError('SLAB10 is for first-time paid members. This account already has a membership.');
 if(membership.state==='unavailable')throw Error('Membership offer eligibility could not be verified.');
 await ensureMembershipCampaign();const db=inventoryDb();
 const paid=await db`SELECT 1 WHERE EXISTS(SELECT 1 FROM ssc_membership_campaign_redemptions WHERE user_id=${userId}) OR EXISTS(SELECT 1 FROM ssc_checkouts WHERE user_id=${userId} AND status IN ('paid','refunded','conflict') AND payload->'metadata'->>'membership' IN ('founding-annual','annual','monthly') AND (payload->'metadata'->>'membership_cents')::integer>coalesce((payload->'metadata'->>'membership_discount_cents')::integer,0))`;
 if(paid.length)throw new MembershipOfferError('SLAB10 is for first-time paid members. This account has already paid for a membership.');
 const user=await (await clerkClient()).users.getUser(userId),customers=new Set<string>();
 const saved=user.privateMetadata[stripeCustomerField()];if(typeof saved==='string')customers.add(saved);if(knownCustomerId)customers.add(knownCustomerId);
 // Include older owned customers in case a billing migration changed the saved ID.
 for await(const customer of stripe.customers.search({query:`metadata['clerk_user_id']:'${userId}'`,limit:100}))if(matchesStripeMode(customer)&&customer.metadata.clerk_user_id===userId)customers.add(customer.id);
 for(const customerId of customers){
  const customer=await stripe.customers.retrieve(customerId);
  if(customer.deleted||!matchesStripeMode(customer)||customer.metadata.clerk_user_id!==userId)throw Error('Membership billing identity could not be verified.');
  for await(const invoice of stripe.invoices.list({customer:customerId,status:'paid',limit:100})){
   if(priorPaidMembershipInvoice(invoice,userId,stripeMode()==='live'))throw new MembershipOfferError('SLAB10 is for first-time paid members. This account has already paid for a membership.');
  }
  for await(const session of stripe.checkout.sessions.list({customer:customerId,status:'complete',limit:100}))if(matchesStripeMode(session)&&session.payment_status==='paid'&&session.metadata&&isMembershipMetadata(session.metadata)&&session.metadata.clerk_user_id===userId&&session.client_reference_id===userId&&(paidMembershipCents(session)??0)>0)throw new MembershipOfferError('SLAB10 is for first-time paid members. This account has already paid for a membership.');
 }
}
export async function scannerOfferAvailability(member:{id:string}|null){
 const base={available:false,code:scannerMembershipOffer.code,discountCents:scannerMembershipOffer.extraDiscountCents,membershipCents:8900,regularCents:14900,expiresAt:scannerMembershipOffer.endsAt};
 if(!scannerMembershipOfferActive())return base;
 if(!member)return {...base,available:true};
 try{await assertFirstPaidMembership(member.id);return {...base,available:true};}catch{return base;}
}
export async function validatedScannerMembershipQuote(userId:string|null){const quote=scannerMembershipQuote();if(userId)await assertFirstPaidMembership(userId);return {...quote,requiresSignIn:!userId};}
export function validCampaignCoupon(coupon:Stripe.Coupon|Stripe.DeletedCoupon,product:string,live:boolean){return !coupon.deleted&&coupon.livemode===live&&coupon.valid&&coupon.duration==='once'&&coupon.amount_off===6000&&coupon.currency==='usd'&&coupon.applies_to?.products?.length===1&&coupon.applies_to.products[0]===product&&coupon.redeem_by===scannerMembershipOffer.endsAt/1000-1;}
export async function ensureCampaignCoupon(stripe:Stripe,price:Stripe.Price,live=stripeMode()==='live',now=Date.now()){
 scannerMembershipQuote(now);const product=typeof price.product==='string'?price.product:price.product.id,metadata=campaignOfferMetadata(product),id=metadata.membership_offer;
 let coupon:Stripe.Coupon|Stripe.DeletedCoupon;
 try{coupon=await stripe.coupons.retrieve(id,{expand:['applies_to']});}catch(error){if((error as {code?:string}).code!=='resource_missing')throw error;coupon=await stripe.coupons.create({id,expand:['applies_to'],duration:'once',amount_off:6000,currency:'usd',applies_to:{products:[product]},redeem_by:scannerMembershipOffer.endsAt/1000-1,name:'First-year offer $50 + SLAB10 $10',metadata:{source:'ssc-scanner-slab10-v1'}},{idempotencyKey:id});}
 if(!validCampaignCoupon(coupon,product,live))throw new MembershipOfferError('SLAB10 is unavailable. Review the current membership price before continuing.');
 return metadata;
}
export function campaignCheckoutFailure(error:unknown){return /MEMBERSHIP_CAMPAIGN_/.test(error instanceof Error?error.message:String(error))?new MembershipOfferError('SLAB10 eligibility or terms changed. Review your membership before continuing.'):error;}
