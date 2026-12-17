import {membershipQuote} from './checkout-presentation';
import {membershipPlanQuote,parseMembershipPlan,type MembershipPlan} from './membership-plan';
import {scannerMembershipQuote} from './membership-campaign-core';
export const enrollmentTermsVersion=membershipPlanQuote('annual').termsVersion;
export type ConsentedCampaign={offerCode:string;termsVersion:string;membershipCents:number;expiresAt:number};
export function enrollmentConsent(campaign?:ConsentedCampaign,now=Date.now(),quotedMembershipCents?:number,plan:MembershipPlan='annual'){
 const quote=membershipPlanQuote(plan,now);
 if(plan==='monthly'&&campaign)throw Error('This code applies to Annual membership.');
 return {plan,interval:quote.interval,currency:quote.currency,recurringCents:quote.recurringCents,version:campaign?.termsVersion||quote.termsVersion,at:now,membershipCents:quotedMembershipCents??quote.membershipCents,...(campaign?{offerCode:campaign.offerCode,membershipCents:campaign.membershipCents,expiresAt:campaign.expiresAt}:{})};
}
export function hasRecentEnrollmentConsent(value:unknown,now=Date.now(),selectedPlan?:MembershipPlan){
 if(!value||typeof value!=='object')return false;
 const consent=value as Record<string,unknown>,plan=consent.plan===undefined?'annual':parseMembershipPlan(consent.plan);
 if(!plan||selectedPlan&&selectedPlan!==plan||typeof consent.at!=='number'||!Number.isFinite(consent.at)||now<consent.at||now-consent.at>=1800000)return false;
 const quote=membershipPlanQuote(plan,now);
 if(consent.plan!==undefined&&(consent.interval!==quote.interval||consent.currency!==quote.currency||consent.recurringCents!==quote.recurringCents||!Number.isSafeInteger(consent.membershipCents)||Number(consent.membershipCents)<50||Number(consent.membershipCents)>quote.membershipCents))return false;
 if(consent.offerCode){try{const offer=scannerMembershipQuote(now);return plan==='annual'&&consent.offerCode===offer.offerCode&&consent.version===offer.termsVersion&&consent.membershipCents===offer.membershipCents&&consent.expiresAt===offer.expiresAt;}catch{return false;}}
 return consent.version===quote.termsVersion;
}
export function enrollmentConsentMatchesQuote(value:unknown,campaign?:ConsentedCampaign,now=Date.now(),quotedMembershipCents?:number,plan:MembershipPlan='annual'){
 if(!hasRecentEnrollmentConsent(value,now,plan))return false;
 const consent=value as Record<string,unknown>;
 if(quotedMembershipCents!==undefined&&(consent.membershipCents??membershipQuote(0,now,plan).membershipCents)!==quotedMembershipCents)return false;
 return campaign?plan==='annual'&&consent.offerCode===campaign.offerCode&&consent.version===campaign.termsVersion&&consent.membershipCents===campaign.membershipCents&&now<campaign.expiresAt:!consent.offerCode&&consent.version===membershipPlanQuote(plan,now).termsVersion;
}
