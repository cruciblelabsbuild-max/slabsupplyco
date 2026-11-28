# Email action inventory — November 28, 2026

All 11 existing templates were connected to source actions. Fifteen lifecycle notices and two scheduled member campaigns bring the total to 28. A lack of sent messages for a template does not itself mean its trigger is missing.

| Activity | Coverage | Source action | Guard / behavior |
|---|---|---|---|
| Membership confirmed | Existing | Verified first paid annual invoice | Your next find. Starts here. artwork; never on signup alone. |
| Membership renewed | New | Paid subscription-cycle invoice | Actual payment and renewal date. |
| Payment failed | New | Open annual invoice with money outstanding | Suppressed after resolution; billing action. |
| Cancellation scheduled | Existing | Owned paid subscription scheduled to cancel | Actual paid-through date. |
| Membership ended | New | Paid subscription actually canceled | Distinct from scheduling cancellation. |
| Order confirmed | Existing | Paid checkout and committed sold inventory | Verified owned paid charge. |
| Order shipped | Existing | Actual carrier transit | Creating a label is insufficient. |
| Order delivered | New | Persisted carrier delivery | Verified delivery tracking event. |
| Order refunded | New | Successful refund of verified card-order charge | Includes cards plus membership checkout; exact refunded amount. |
| Monthly referral reminder | New | Paid-member day-seven anniversary, then monthly | Actual member code; active membership and topic preference; no catch-up blast. |
| Weekly featured member deal | New | Paid-member day three, then weekly | Real available card, current pricing, collector narrative and purchase/browse CTAs; stock rechecked. |
| Referral rewarded | New | Verified first membership payment with attributed referral and committed $30 wallet entry | One reward per new member; refunds/disputes reverse the reward. |
| Trade submitted | Existing | Committed member submission | No fabricated valuation. |
| Trade offer | Existing | Current initial actionable offer | Actual offered credit. |
| Trade revised offer | New | Current replacement or inspection offer | Member must review and accept. |
| Trade information needed | New | Admin requests information | Only the current unresolved request. |
| Trade address needed | New | Approved shipping job blocked by missing address | Skipped if the saved profile address is complete. |
| Trade label | Existing | Accepted approved saved label | Private download; verified manual exceptions supported. |
| Trade received | New | Admin physical check-in | Carrier delivery alone does not claim inspection receipt. |
| Trade declined | New | Admin declines submission | Current declined state. |
| Trade return arranged | New | Finalized return decision | Never before the return decision. |
| Trade return shipped | New | Verified return carrier movement | Approved shipment and matching tracking. |
| Trade return delivered | New | Verified return carrier delivery | Approved shipment and matching delivery event. |
| Trade credit posted | Existing | Actual posted credit ledger entry | No pending amount represented as available. |
| Ticket requested | New | Committed annual ticket request | One acknowledgement; actual event and two-business-day expectation. |
| Ticket ready | Existing | Admin uploads and delivers the ticket | Private member-owned download. |
| Grail upcoming | Existing | Verified drop in the 5–7 day window | Paid eligible member, opt-in, available verified inventory. |
| Grail live | Existing | Verified available drop opens | Opt-in, eligibility and inventory rechecked; excludes purchasers. |

## Delivery and deliberate exclusions

Immediate payment callbacks now include failed invoices and refund events on the existing **test** Stripe webhook. Persisted trade, shipment and ticket activity is also recovered by the five-minute email worker. Notifications are deduplicated, source-verified and suppressed when no longer relevant. Newly added notices do not backfill historical actions.

Clerk owns authentication, verification and password recovery. Stripe owns its configured financial receipts and membership-only/renewal refund receipts; branded card-order refund notices are added here. Account-level Stripe receipt settings still need Dashboard verification before live billing. No duplicate Resend authentication flow was added.

Bag changes, votes and routine profile edits do not send email. Legacy waitlist and note forms are outside the current paid-membership journey and were not reactivated. Internal shipping failures remain operational exceptions rather than misleading member confirmations. No abandoned-checkout campaign was added.

## Observed baseline

The aggregate delivery log showed 11 sent and 11 delivered provider events. No recipient addresses or message bodies were exported. Newly added notices were checked with fixtures and rollback-only database tests; no customer test emails or fake customer transactions were created.

## Launch limits unchanged

Stripe and Shippo remain in test mode. This release does not enable live payment or shipping. Production Resend delivery remains real. The business mailing address for promotional emails and account-level billing receipt preferences remain separate launch setup items.
