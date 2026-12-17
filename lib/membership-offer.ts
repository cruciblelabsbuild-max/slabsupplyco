import {validCampaignOfferMetadata} from './membership-campaign-core';
import {validReferralOffer} from './referral-offer';
import {stripeMode} from "./stripe-mode";
import type Stripe from "stripe";
import {annualMembership,membershipPromotion,membershipPromotionActive,monthlyMembershipPromotion,monthlyMembershipPromotionActive,type MembershipPlan} from "./membership-plan";
/** Fail closed if the product-scoped, first-invoice discount is not configured correctly. */
export async function verifyMembershipOffer(stripe:Stripe,price:Stripe.Price,plan:MembershipPlan='annual'){
 if(plan==='monthly'){
  if(!monthlyMembershipPromotionActive())return;
  const coupon=await stripe.coupons.retrieve(monthlyMembershipPromotion.couponId,{expand:['applies_to']});
  const product=typeof price.product==='string'?price.product:price.product.id;
  if(!validMonthlyMembershipCoupon(coupon,product,stripeMode()==='live'))throw Error('Membership offer is unavailable.');
  return;
 }
 if(!membershipPromotionActive())return;
 const coupon=await stripe.coupons.retrieve(membershipPromotion.couponId,{expand:["applies_to"]});
 const product=typeof price.product==="string"?price.product:price.product.id;
 if(!validMembershipCoupon(coupon,product,stripeMode()==='live'))throw Error("Membership offer is unavailable.");
}

export function validMembershipCoupon(coupon:Stripe.Coupon|Stripe.DeletedCoupon,product:string,live:boolean){
 return !(coupon.deleted||coupon.livemode!==live||!coupon.valid||coupon.currency!=="usd"||coupon.amount_off!==annualMembership.regularAmountCents-annualMembership.amountCents||coupon.duration!=="once"||coupon.applies_to?.products?.length!==1||coupon.applies_to.products[0]!==product||![membershipPromotion.endsAt/1000-1,membershipPromotion.endsAt/1000].includes(coupon.redeem_by??0));
}
export function validMonthlyMembershipCoupon(coupon:Stripe.Coupon|Stripe.DeletedCoupon,product:string,live:boolean){
 return !(coupon.deleted||coupon.livemode!==live||!coupon.valid||coupon.currency!=='usd'||coupon.amount_off!==400||coupon.duration!=='once'||coupon.applies_to?.products?.length!==1||coupon.applies_to.products[0]!==product||![monthlyMembershipPromotion.endsAt/1000-1,monthlyMembershipPromotion.endsAt/1000].includes(coupon.redeem_by??0));
}
/** Existing invoices remain historical; only verified offer payments receive a discount. */
export function paidMembershipCents(session:Pick<Stripe.Checkout.Session,"metadata"|"total_details">):number|null{
 const m=session.metadata||{},gross=Number(m.membership_cents||0),discount=Number(m.membership_discount_cents||0);
 if(!Number.isSafeInteger(gross)||gross<0||!Number.isSafeInteger(discount)||discount<0||discount>gross)return null;
 if(discount&&m.membership_offer===monthlyMembershipPromotion.couponId)return m.membership_plan==='monthly'&&gross===1999&&discount===400&&session.total_details?.amount_discount===400?1599:null;
 if(discount&&m.membership_campaign_code)return validCampaignOfferMetadata(m)&&session.total_details?.amount_discount===6000?8900:null;
 if(discount&&m.membership_offer?.startsWith('ssc-referral-v1-'))return validReferralOffer(m)&&session.total_details?.amount_discount===discount?gross-discount:null;
 if(discount&&(m.membership_offer!==membershipPromotion.couponId||gross!==14900||discount!==5000||session.total_details?.amount_discount!==discount))return null;
 return gross-discount;
}
