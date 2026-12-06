import {membershipPromotion,membershipPromotionActive} from './membership-plan';
/** Public offer copy only; subscription identifiers and billing terms stay unchanged. */
export function membershipOfferBannerText(now=Date.now()){
 return membershipPromotionActive(now)?`Get your first year for $${membershipPromotion.amount} when you join by Dec. 31.`:null;
}
