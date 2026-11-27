import {membershipPromotion} from '../../lib/membership-plan';
export const offerCoupon={id:membershipPromotion.couponId,deleted:false,livemode:false,valid:true,currency:'usd',amount_off:5000,duration:'once',applies_to:{products:['prod_annual']},redeem_by:membershipPromotion.endsAt/1000-1};
