import {membershipPlanQuery,parseMembershipPlan,type MembershipPlan} from './membership-plan';
import {enrollmentOfferQuery,scannerOfferCode} from './enrollment-campaign';
import {enrollmentArrivalUrl} from "./member-arrival";
import {hasRecentEnrollmentConsent} from "./enrollment-consent";
import {cardQuery,safeCardSlug} from "./card-intent";
// Route enrollment transfers through the dedicated sign-in page, preserving checkout intent.
export function enrollmentSignInUrl(next?: string,card?: string,offerCode?:string,plan?:MembershipPlan) {
  return `/sign-in?checkout=continue${next === "trades" ? "&next=trades" : ""}${cardQuery(card)}${enrollmentOfferQuery(offerCode)}${membershipPlanQuery(plan)}`;
}
export function existingAccountError(errors: readonly unknown[] | null | undefined) {
  return Boolean(errors?.some(error => error && typeof error === "object" && "code" in error &&
    (error.code === "form_identifier_exists" || error.code === "identifier_already_signed_up")));
}

// OAuth reloads the document. Preserve the inline step and every checkout parameter.
export function enrollmentIdentityUrl(href:string,identity:"sign-in"|"sign-up") {
 const url=new URL(href);
 url.searchParams.set("identity",identity);
 return url.pathname+url.search+url.hash;
}
export function enrollmentAuthResume(identity:string|undefined,hash:string,consent:unknown,now=Date.now()) {
 const accepted=hasRecentEnrollmentConsent(consent,now);
 // Finish an in-progress provider callback even if consent has expired. Payment
 // still requires current consent; authentication itself never grants membership.
 const callback=/^#\/sso-callback(?:[/?]|$)/.test(hash);
 return {showIdentity:Boolean(identity&&accepted)||callback,accepted};
}

// Membership-only authentication returns directly to the consent-aware checkout
// resume. Card enrollment still needs the membership-aware arrival resolver.
export function enrollmentAuthDestination(next?:string,card?:string,offerCode?:string,plan?:MembershipPlan){
 return (card?enrollmentArrivalUrl(next,card,plan):`/join?checkout=continue${next==="trades"?"&next=trades":""}`)+enrollmentOfferQuery(offerCode)+(card?'':membershipPlanQuery(plan));
}

export function restoredEnrollmentSignIn(value:unknown,path:string,now=Date.now()){
 if(!path.startsWith('/sign-in/')||!value||typeof value!=='object')return null;
 const saved=value as Record<string,unknown>;
 if(saved.enrollment!==true||typeof saved.at!=='number'||!Number.isFinite(saved.at)||now<saved.at||now-saved.at>=30*60000)return null;
 return {enrollment:true as const,next:saved.next==='trades'?'trades' as const:'home' as const,card:saved.card==='bag'?'bag':safeCardSlug(saved.card),...(scannerOfferCode(saved.offerCode)?{offerCode:'SLAB10'}:{}),...(parseMembershipPlan(saved.plan)?{plan:parseMembershipPlan(saved.plan)!}:{})};
}
