import {enrollmentOfferQuery} from './enrollment-campaign';
import { cardQuery, safeCardSlug } from "./card-intent";
export function enrollmentArrivalUrl(next?:string,card?:string){
 return `/member-entry?checkout=continue${next==="trades"?"&next=trades":""}${cardQuery(card)}`;
}
export function memberArrivalDestination({activeMembership,next,card,offerCode}:{enrollment:boolean;activeMembership:boolean;next?:string;card?:string;offerCode?:string}){
 const slug=safeCardSlug(card);
 if(card==="bag")return "/checkout?bag=1&continue=1"+enrollmentOfferQuery(offerCode);
 if(slug)return `/checkout?card=${slug}&continue=1`+enrollmentOfferQuery(offerCode);
 if(!activeMembership)return `/join?checkout=continue${next==="trades"?"&next=trades":""}${cardQuery(card)}${enrollmentOfferQuery(offerCode)}`;
 return next==="trades"?"/trade-ins#start-trade":"/account";
}
