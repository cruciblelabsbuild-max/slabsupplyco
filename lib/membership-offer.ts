import {validReferralOffer} from './referral-offer';
import {matchesStripeMode} from "./stripe-mode";
import type Stripe from "stripe";
import {annualMembership,membershipPromotion,membershipPromotionActive} from "./membership-plan";
/** Fail closed if the product-scoped, first-invoice discount is not configured correctly. */
export async function verifyMembershipOffer(stripe:Stripe,price:Stripe.Price){
 if(!membershipPromotionActive())return;
 const coupon=await stripe.coupons.retrieve(membershipPromotion.couponId,{expand:["applies_to"]});
 const product=typeof price.product==="string"?price.product:price.product.id;
 if(coupon.deleted||!matchesStripeMode(coupon)||!coupon.valid||coupon.currency!=="usd"||coupon.amount_off!==annualMembership.regularAmountCents-annualMembership.amountCents||coupon.duration!=="once"||coupon.applies_to?.products?.length!==1||coupon.applies_to.products[0]!==product||coupon.redeem_by!==membershipPromotion.endsAt/1000-1)throw Error("Membership offer is unavailable.");
}
/** Existing invoices remain historical; only verified offer payments receive a discount. */
export function paidMembershipCents(session:Pick<Stripe.Checkout.Session,"metadata"|"total_details">):number|null{
 const m=session.metadata||{},gross=Number(m.membership_cents||0),discount=Number(m.membership_discount_cents||0);
 if(!Number.isSafeInteger(gross)||gross<0||!Number.isSafeInteger(discount)||discount<0||discount>gross)return null;
 if(discount&&m.membership_offer?.startsWith('ssc-referral-v1-'))return validReferralOffer(m)&&session.total_details?.amount_discount===discount?gross-discount:null;
 if(discount&&(m.membership_offer!==membershipPromotion.couponId||gross!==14900||discount!==5000||session.total_details?.amount_discount!==discount))return null;
 return gross-discount;
}
