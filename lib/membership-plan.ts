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
  get amount() { return membershipPromotionActive() ? membershipPromotion.amount : this.regularAmount; },
  get amountCents() { return this.amount * 100; },
  get display() { return `$${this.amount}`; },
  get termsVersion() { return membershipPromotionActive() ? "annual-149-first-year-99-2026-v1" : "annual-149-v1"; },
  get renewalCopy() { return membershipPromotionActive() ? "$99 for the first year, then $149/year. Renews annually until canceled." : "$149/year. Renews annually until canceled."; },
  currency: "usd",
} as const;
export const membershipOfferMetadata = () => ({
  membership_cents: String(annualMembership.regularAmountCents),
  ...(membershipPromotionActive() ? {membership_discount_cents: String(annualMembership.regularAmountCents - membershipPromotion.amount * 100), membership_offer: membershipPromotion.couponId} : {}),
});
export const membershipOfferDiscount = () => membershipPromotionActive() ? {discounts: [{coupon: membershipPromotion.couponId}]} : {};

/** First-party scanner offer is intentionally limited to the approved 2026 intro window. */
export const scannerMembershipOffer={enabled:true,code:'SLAB10',extraDiscountCents:1000,endsAt:membershipPromotion.endsAt,termsVersion:'annual-149-first-year-89-slab10-2026-v1'} as const;
export const scannerMembershipOfferActive=(now=Date.now())=>scannerMembershipOffer.enabled&&membershipPromotionActive(now)&&now<scannerMembershipOffer.endsAt;
