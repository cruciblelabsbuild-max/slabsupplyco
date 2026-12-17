import {membershipPlanQuery,type MembershipPlan} from './membership-plan';
import {enrollmentOfferQuery} from './enrollment-campaign';
import { cardQuery, safeCardSlug } from "./card-intent";
export function enrollmentArrivalUrl(next?:string,card?:string,plan?:MembershipPlan){
 return `/member-entry?checkout=continue${next==="trades"?"&next=trades":""}${cardQuery(card)}${membershipPlanQuery(plan)}`;
}
export function memberArrivalDestination({activeMembership,next,card,offerCode,plan}:{enrollment:boolean;activeMembership:boolean;next?:string;card?:string;offerCode?:string;plan?:MembershipPlan}){
 const slug=safeCardSlug(card);
 if(card==="bag")return "/checkout?bag=1&continue=1"+enrollmentOfferQuery(offerCode)+membershipPlanQuery(plan);
 if(slug)return `/checkout?card=${slug}&continue=1`+enrollmentOfferQuery(offerCode)+membershipPlanQuery(plan);
 if(!activeMembership)return `/join?checkout=continue${next==="trades"?"&next=trades":""}${cardQuery(card)}${enrollmentOfferQuery(offerCode)}${membershipPlanQuery(plan)}`;
 return next==="trades"?"/trade-ins#start-trade":"/account";
}
