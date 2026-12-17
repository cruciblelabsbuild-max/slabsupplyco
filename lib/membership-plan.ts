/** Regular annual rate stays intact; the first-year offer expires automatically. */
export const membershipPromotion = {
  enabled: true,
  amount: 99,
  endsAt: Date.parse("2027-01-01T05:00:00Z"), // End of December 31, New York time.
  couponId: "ssc-first-year-2026-50",
} as const;
export const membershipPromotionActive = (now = Date.now()) => membershipPromotion.enabled && now < membershipPromotion.endsAt;
export const annualMembership = {
  regularAmount: 149,
  regularAmountCents: 14900,
  regularDisplay: "$149",
  get amount() { return membershipPlanQuote('annual').membershipCents / 100; },
  get amountCents() { return this.amount * 100; },
  get display() { return `$${this.amount}`; },
  get termsVersion() { return membershipPlanQuote('annual').termsVersion; },
  get renewalCopy() { const quote=membershipPlanQuote('annual');return quote.introductory?`${membershipMoney(quote.membershipCents)} for the first year, then ${membershipMoney(quote.recurringCents)}/year. Renews annually until canceled.`:`${membershipMoney(quote.recurringCents)}/year. Renews annually until canceled.`; },
  currency: "usd",
} as const;
/** First-party scanner offer is intentionally limited to the approved 2026 intro window. */
export const scannerMembershipOffer={enabled:true,code:'SLAB10',extraDiscountCents:1000,endsAt:membershipPromotion.endsAt,termsVersion:'annual-149-first-year-89-slab10-2026-v1'} as const;
export const scannerMembershipOfferActive=(now=Date.now())=>scannerMembershipOffer.enabled&&membershipPromotionActive(now)&&now<scannerMembershipOffer.endsAt;


export type MembershipPlan='annual'|'monthly';
export const parseMembershipPlan=(value:unknown):MembershipPlan|null=>value==='annual'||value==='monthly'?value:null;
export const selectedMembershipPlan=(value:unknown):MembershipPlan=>parseMembershipPlan(value)||'annual';
export const membershipPlanQuery=(value:unknown)=>parseMembershipPlan(value)?`&plan=${value}`:'';
export const monthlyMembershipPromotion={enabled:true,amountCents:1599,endsAt:membershipPromotion.endsAt,couponId:'ssc-monthly-first-month-2026-4'} as const;
export const monthlyMembershipPromotionActive=(now=Date.now())=>monthlyMembershipPromotion.enabled&&now<monthlyMembershipPromotion.endsAt;
export const membershipMoney=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100?2:0}).format(cents/100);
/** Signup prices only. Existing Stripe subscriptions retain their actual agreed Price. */
export function membershipPlanQuote(plan:MembershipPlan='annual',now=Date.now()){
 const annual=plan==='annual',introductory=annual?membershipPromotionActive(now):monthlyMembershipPromotionActive(now);
 const recurringCents=annual?(introductory?14900:14999):1999;
 const membershipCents=introductory?(annual?membershipPromotion.amount*100:monthlyMembershipPromotion.amountCents):recurringCents;
 const interval=annual?'year' as const:'month' as const;
 const termsVersion=annual?(introductory?'annual-149-first-year-99-2026-v1':'annual-14999-v1'):(introductory?'monthly-1999-first-month-1599-2026-v1':'monthly-1999-v1');
 const renewalCopy=`${introductory?`Then ${membershipMoney(recurringCents)}/${interval}. `:''}Renews ${annual?'annually':'monthly'} until canceled.`;
 return {plan,interval,intervalCount:1 as const,currency:'usd' as const,regularCents:recurringCents,recurringCents,membershipCents,foundingDiscountCents:recurringCents-membershipCents,codeDiscountCents:0,termsVersion,firstYear:annual&&introductory,introductory,renewalCopy};
}
export const membershipOfferMetadata=(plan:MembershipPlan='annual',now=Date.now()):Record<string,string>=>{
 const quote=membershipPlanQuote(plan,now);
 return {membership_cents:String(quote.recurringCents),membership_plan:plan,membership_terms_version:quote.termsVersion,...(quote.foundingDiscountCents?{membership_discount_cents:String(quote.foundingDiscountCents),membership_offer:plan==='annual'?membershipPromotion.couponId:monthlyMembershipPromotion.couponId}:{})};
};
export const membershipOfferDiscount=(plan:MembershipPlan='annual',now=Date.now())=>{const offer=membershipOfferMetadata(plan,now);return offer.membership_offer?{discounts:[{coupon:offer.membership_offer}]}:{};};
/** Recognition of metadata is a routing/reporting hint; access also verifies the actual Stripe item. */
export function membershipMetadataPlan(metadata:Record<string,string>|null|undefined):MembershipPlan|null{
 const marker=metadata?.membership,plan=marker==='founding-annual'?'annual':parseMembershipPlan(marker);
 return plan&&(!metadata?.membership_plan||metadata.membership_plan===plan)?plan:null;
}
export const isMembershipMetadata=(metadata:Record<string,string>|null|undefined)=>membershipMetadataPlan(metadata)!==null;
