# Admin referrals and action counts

The shared admin navigation includes Referrals on every authenticated admin section. The referral report shows member codes, referrer and invited member, issued credit, reversal status and ledger exceptions. Reports use persisted reward/code/wallet records, paginate at 50 rows, and resolve only the member identities on the current page. No sample referrals, manual rewards or new payment behavior are introduced.

Only administrators can read the reports or action-count endpoint. Both the page and endpoint check the existing Clerk privateMetadata.tradeAdmin permission. Counts are private/no-store, cached server-side for 20 seconds, polled by visible admin pages every 30 seconds, and refreshed after admin mutations or returning to the tab. Each section fails independently: an unavailable count shows an exclamation indicator rather than a false zero. Zero counts have no badge. Pricing and analytics have no server-side work queue and receive no artificial badge.

- Trade desk: requests to quote, arrivals to inspect, approved credit to issue, return packages to dispatch, shipping approvals/card-count confirmations and shipping failures. Member responses, inbound shipment waiting, routine automatic label processing, carrier transit, drafts and completed trades are excluded.
- Orders: inventory-backed paid orders requiring shipping approval, packing, handoff or exception/payment review. Actual Stripe payment status is checked; refunded, handed-off, in-transit and delivered orders are excluded. Automatic label processing alone does not require an administrator. All candidate inventory-backed orders are considered, not just the first page of the order desk.
- Inventory: imported rows pending sourcing, review or publication.
- Member tickets: requested tickets with no delivered PDF. Delivery removes the request from the count. The existing upload, holder confirmation, PDF delivery, email and one-ticket safeguards are unchanged.
- Referrals: missing or inconsistent reward/reversal wallet entries. Normal successful referrals are automatic and never counted as work.

Verification: state-based tests distinguish operator work from waiting/completed states. Both report views and all counts were read against existing test records without creating business data. Names and emails were not printed. The empty referral report correctly shows zero codes and zero paid referrals. The production build and scoped lint/type checks pass; existing image lint warnings remain.
