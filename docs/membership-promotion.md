# Founding first-year membership offer

Regular annual rate: $149. Through December 31, 2026 (New York time), new memberships receive $50 off the first annual payment, for $99 in the first year. Renewals remain $149/year. Existing subscriptions are not modified.

`lib/membership-plan.ts` owns the promotional window, display amount, consent version, coupon identity and regular renewal price. Set the promotion's `enabled` flag to false to end it early; it expires automatically at `2027-01-01T05:00:00Z`. The shared price component removes the strikethrough after expiration. The calculator uses the currently offered first-year amount; its default result is $496 during the offer, and $446 at the regular rate.

Stripe test coupon `ssc-first-year-2026-50` is $50 off once, restricted to the existing annual membership product, with the same redemption deadline. Every membership checkout validates its duration, amount, product restriction, mode and expiry. No discount applies to card-only purchases. The regular annual recurring Price stays at $149. Membership-plus-card checkouts preserve card prices and inventory settlement, while order and email records show the actual discounted membership payment. Renewal/cancellation copy discloses $99 first year, then $149/year.

The checkout identity includes the current consent version so a previously opened full-price session is replaced rather than reused. Historical full-price orders and subscriptions retain their stored amounts. No live billing is enabled by this change.
