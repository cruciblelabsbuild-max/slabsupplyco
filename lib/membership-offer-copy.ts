import {membershipPromotion,membershipPromotionActive} from './membership-plan';
/** Public offer copy only; subscription identifiers and billing terms stay unchanged. */
export function membershipOfferBannerText(now=Date.now()){
 return membershipPromotionActive(now)?`Join by Dec. 31 for $${membershipPromotion.amount} your first year.`:null;
}
