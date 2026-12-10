import {membershipQuote} from './checkout-presentation';
import {annualMembership} from './membership-plan';
import {currentMembershipTerms,scannerMembershipQuote} from './membership-campaign-core';
export const enrollmentTermsVersion=annualMembership.termsVersion;
export type ConsentedCampaign={offerCode:string;termsVersion:string;membershipCents:number;expiresAt:number};
export function enrollmentConsent(campaign?:ConsentedCampaign,now=Date.now(),quotedMembershipCents?:number){
 return {version:campaign?.termsVersion||currentMembershipTerms(now),at:now,...(quotedMembershipCents!==undefined?{membershipCents:quotedMembershipCents}:{}),...(campaign?{offerCode:campaign.offerCode,membershipCents:campaign.membershipCents,expiresAt:campaign.expiresAt}:{})};
}
export function hasRecentEnrollmentConsent(value:unknown,now=Date.now()){
 if(!value||typeof value!=='object')return false;
 const consent=value as Record<string,unknown>;
 if(typeof consent.at!=='number'||!Number.isFinite(consent.at)||now<consent.at||now-consent.at>=1800000)return false;
 if(consent.offerCode){try{const quote=scannerMembershipQuote(now);return consent.offerCode===quote.offerCode&&consent.version===quote.termsVersion&&consent.membershipCents===quote.membershipCents&&consent.expiresAt===quote.expiresAt;}catch{return false;}}
 return consent.version===currentMembershipTerms(now);
}
export function enrollmentConsentMatchesQuote(value:unknown,campaign?:ConsentedCampaign,now=Date.now(),quotedMembershipCents?:number){
 if(!hasRecentEnrollmentConsent(value,now))return false;
 const consent=value as Record<string,unknown>;
 if(quotedMembershipCents!==undefined&&(consent.membershipCents??membershipQuote(0,now).membershipCents)!==quotedMembershipCents)return false;
 return campaign?consent.offerCode===campaign.offerCode&&consent.version===campaign.termsVersion&&consent.membershipCents===campaign.membershipCents&&now<campaign.expiresAt:!consent.offerCode&&consent.version===currentMembershipTerms(now);
}
