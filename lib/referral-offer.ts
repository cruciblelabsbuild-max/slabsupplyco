import {annualMembership} from './membership-plan';
export const referralCouponId=(product:string,baseDiscount:number,extraDiscount:number)=>`ssc-referral-v1-${product}-${baseDiscount}-${extraDiscount}`;
export function referralOfferMetadata(product:string,extraDiscount:number,baseDiscount=annualMembership.regularAmountCents-annualMembership.amountCents,regularCents=14900){
 if(!/^prod_[A-Za-z0-9]+$/.test(product)||!Number.isSafeInteger(extraDiscount)||extraDiscount<1||extraDiscount>regularCents-baseDiscount-50||![14900,14999].includes(regularCents)||![0,5000].includes(baseDiscount)||regularCents===14999&&baseDiscount!==0)throw Error('This referral discount is not available.');
 return {membership_cents:String(regularCents),membership_discount_cents:String(baseDiscount+extraDiscount),membership_offer:referralCouponId(product,baseDiscount,extraDiscount),membership_product:product,referral_discount_cents:String(extraDiscount),membership_base_discount_cents:String(baseDiscount)};
}
export function validReferralOffer(m:Record<string,string>){
 try{const expected=referralOfferMetadata(m.membership_product,Number(m.referral_discount_cents),Number(m.membership_base_discount_cents),Number(m.membership_cents));return Object.entries(expected).every(([key,value])=>m[key]===value);}catch{return false;}
}
