import {referralCouponLabel} from './checkout-presentation';
import type Stripe from 'stripe';
import {inventoryDb} from './inventory-db';
import {ensureAffiliates} from './affiliates';
import {isAffiliateCode} from './affiliate-input';
import {stripeMode} from './stripe-mode';
import {membershipPromotion,membershipPromotionActive} from './membership-plan';
import {referralOfferMetadata} from './referral-offer';
export async function affiliateMembershipOffer(code:string|undefined,price:Stripe.Price,stripe:Stripe){
 if(!code||!isAffiliateCode(code))return undefined;await ensureAffiliates();
 const row=(await inventoryDb()`SELECT discount_cents FROM ssc_affiliate_codes WHERE code=${code} AND active`)[0];
 if(!row)throw Error('This referral code is not available.');if(!row.discount_cents)return undefined;
 return ensureReferralCoupon(stripe,price,Number(row.discount_cents));
}
export async function ensureReferralCoupon(stripe:Stripe,price:Stripe.Price,discountCents:number,live=stripeMode()==='live'){
 const product=typeof price.product==='string'?price.product:price.product.id;
 const regular=price.unit_amount??14900;
 if(![14900,14999].includes(regular)||price.recurring&&price.recurring.interval!=='year')throw Error('This code applies to Annual membership.');
 const base=regular===14900&&membershipPromotionActive()?5000:0;
 const offer=referralOfferMetadata(product,discountCents,base,regular),id=offer.membership_offer,amount=Number(offer.membership_discount_cents),redeemBy=Number(offer.membership_base_discount_cents)?membershipPromotion.endsAt/1000-1:null;
 const label=referralCouponLabel(Number(offer.membership_base_discount_cents),discountCents);
 let created=false;let coupon:Stripe.Coupon|Stripe.DeletedCoupon;
 try{coupon=await stripe.coupons.retrieve(id,{expand:['applies_to']});}catch(e){if((e as {code?:string}).code!=='resource_missing')throw e;created=true;coupon=await stripe.coupons.create({id,expand:['applies_to'],duration:'once',amount_off:amount,currency:'usd',applies_to:{products:[product]},name:label,...(redeemBy?{redeem_by:redeemBy}:{}),metadata:{source:'ssc-referral-v1'}},{idempotencyKey:id});}
 if(coupon.deleted||coupon.livemode!==live||!coupon.valid||coupon.duration!=='once'||coupon.amount_off!==amount||coupon.currency!=='usd'||coupon.applies_to?.products?.length!==1||coupon.applies_to.products[0]!==product||(coupon.redeem_by||null)!==redeemBy)throw Error('This referral discount is not available.');
 if(!created&&coupon.name!==label)await stripe.coupons.update(id,{name:label});
 return offer;
}
