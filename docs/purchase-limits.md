# Member purchase limits

Defaults: one copy per product/listing per rolling 30 days; one grail per scheduled drop month; five physical member-deal cards per rolling 30 days. Grail purchases are excluded from the member-deal count. Sets count their physical cards. Limits follow authenticated member IDs, not browser storage. They do not detect a person creating multiple accounts.

The Inventory admin page controls the member-deal cap (1–100). The other two rules remain fixed. Changes are audited and apply to newly created checkouts; already-open checkouts keep their approved allowance. No ordinary admin override or member bypass is provided.

Database triggers validate every new managed checkout, atomically snapshot its product identities, physical counts and grail-drop membership, and serialize the allowance by member. An unpaid open checkout temporarily uses allowance, but does not reserve inventory from other members. Existing one-open-checkout-per-user and idempotent retry safeguards remain in place. A canceled/released checkout frees its allowance. Paid records count for the rolling window; records marked refunded do not. A Stripe refund that leaves the order record marked paid remains counted. New paid records use completion/reconciliation time; historical records without that timestamp use their recorded checkout creation time.

Both Stripe and credit-only checkout use the same database enforcement. Quota rejection happens before a new Stripe checkout is created or any credit is spent. Payment settlement retains the existing first-paid-stock allocation, conflict refunds and credit-ledger behavior. The quota migration does not alter historical orders or stock, apart from adding immutable purchase-limit snapshots.

`ensurePurchaseLimits()` initializes the schema after the existing credit, catalog and grail schemas. The public policy endpoint and admin Inventory settings initialize it, as do all managed payment and credit-only checkout entry points. Migration and defaults are idempotent.

Run `node --import tsx --test tests/purchase-limits-db.test.ts` for isolated PostgreSQL tests using PGlite. No Stripe requests or live database writes are performed by these tests. They cover rolling windows, copy identity, drop identity, physical card counts, pending requests, cancellation, repeat settlement, credit orders, changed settings, and migration replay. PGlite serializes database requests; production concurrency additionally relies on the PostgreSQL advisory locks and existing unique pending-checkout index.
