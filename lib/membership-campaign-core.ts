import {annualMembership,membershipPlanQuote,isMembershipMetadata,type MembershipPlan,scannerMembershipOffer,scannerMembershipOfferActive} from './membership-plan';
import {membershipQuote} from './checkout-presentation';
export const normalizeMembershipCampaign=(value:unknown)=>typeof value==='string'?value.trim().toUpperCase():'';
export function scannerMembershipQuote(now=Date.now()){
 if(!scannerMembershipOfferActive(now))throw new MembershipOfferError('SLAB10 has ended. Review the current membership price before continuing.',now);
 return {kind:'membership-campaign' as const,code:scannerMembershipOffer.code,offerCode:scannerMembershipOffer.code,...membershipQuote(scannerMembershipOffer.extraDiscountCents,now),termsVersion:scannerMembershipOffer.termsVersion,expiresAt:scannerMembershipOffer.endsAt};
}
export function currentMembershipTerms(now=Date.now(),plan:MembershipPlan='annual'){return membershipPlanQuote(plan,now).termsVersion;}
export class MembershipOfferError extends Error{
 readonly code='MEMBERSHIP_OFFER_CHANGED';readonly status=409;
 constructor(message:string,now=Date.now(),plan:MembershipPlan='annual'){super(message);this.quote=membershipQuote(0,now,plan);this.termsVersion=this.quote.termsVersion;}
 readonly quote:ReturnType<typeof membershipQuote>;readonly termsVersion:string;
}
export function campaignOfferMetadata(product:string){
 if(!/^prod_[A-Za-z0-9]+$/.test(product))throw Error('Membership product is unavailable.');
 return {membership_cents:String(annualMembership.regularAmountCents),membership_discount_cents:'6000',membership_offer:`ssc-scanner-slab10-v1-${product}`,membership_product:product,membership_campaign_code:'SLAB10',membership_campaign_extra_cents:'1000',membership_base_discount_cents:'5000',membership_campaign_expires_at:String(scannerMembershipOffer.endsAt),membership_terms_version:scannerMembershipOffer.termsVersion};
}
export function validCampaignOfferMetadata(metadata:Record<string,string>){
 try{return Object.entries(campaignOfferMetadata(metadata.membership_product)).every(([key,value])=>metadata[key]===value)&&!metadata.referral_code&&!metadata.referral_discount_cents&&(!metadata.membership_plan||metadata.membership_plan==='annual');}catch{return false;}
}
export function assertCampaignSelection(input:{plan?:unknown;offerCode?:unknown;referralCode?:unknown;expectedMembershipCents?:unknown;membershipTermsVersion?:unknown},now=Date.now()){
 const offer=normalizeMembershipCampaign(input.offerCode);
 if(!offer){if(input.offerCode!==undefined&&input.offerCode!==null&&input.offerCode!=='')throw new MembershipOfferError('This membership offer is not available.',now);return null;}
 if(input.plan==='monthly')throw new MembershipOfferError('This code applies to Annual membership.',now,'monthly');
 if(offer!=='SLAB10')throw new MembershipOfferError('This membership offer is not available.',now);
 if(input.referralCode)throw new MembershipOfferError('Choose either SLAB10 or your referral code. Membership offers cannot be combined.',now);
 const quote=scannerMembershipQuote(now);
 if(input.expectedMembershipCents!==quote.membershipCents||input.membershipTermsVersion!==quote.termsVersion)throw new MembershipOfferError('Review the current SLAB10 price and renewal terms before continuing.',now);
 return quote;
}
export function membershipOfferErrorBody(error:MembershipOfferError){return {message:error.message,code:error.code,quote:error.quote,termsVersion:error.termsVersion};}

export function priorPaidMembershipInvoice(invoice:{livemode:boolean;status:string|null;amount_paid:number;currency:string;billing_reason:string|null;parent?:{subscription_details?:{metadata?:Record<string,string>|null}|null}|null},userId:string,live:boolean){
 const metadata=invoice.parent?.subscription_details?.metadata;
 if(invoice.livemode!==live||invoice.status!=='paid'||invoice.amount_paid<=0||invoice.currency!=='usd'||!metadata||!isMembershipMetadata(metadata)||metadata.clerk_user_id&&metadata.clerk_user_id!==userId)return false;
 // A free first invoice with one-time card purchases is not a paid membership.
 if(invoice.billing_reason==='subscription_create'&&metadata.initial_membership_cents!==undefined&&Number(metadata.initial_membership_cents)===0)return false;
 return true;
}
