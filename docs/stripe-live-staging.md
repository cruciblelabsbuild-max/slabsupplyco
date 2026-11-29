# Stripe live staging

Prepared November 28, 2026; live checkout activated November 29 with explicit owner approval. Production now uses `STRIPE_MODE=live` and `STRIPE_LIVE_ACTIVATION_APPROVED=true`. Deployment `76NR8q7UbaYZkVQbYKXMxMHpnREt` applied the switch. Local development retains test-mode configuration.

The owner chose manual fulfillment until live shipping is configured. Production `SHIPPO_AUTOMATION_ENABLED=false` and `SHIPPO_TEST_WORKFLOWS_ENABLED=false` prevent automatic test-label issuance. No live shipping activation or label purchase was authorized. The test-environment SLABJONATHAN offer was deliberately not copied into the live database.

## Connected configuration

The live annual membership price is $149 USD/year. The product-scoped first-invoice coupon reduces the first year to $99 through December 31, 2026 (New York time). The live customer portal supports saved-card updates and cancellation at the end of the billing period. Credentials and signing secrets are stored only as private Vercel production settings.

The live webhook is registered at `https://www.slabsupply.co/api/stripe/webhook` for checkout completion/expiry, paid/failed invoices, subscription changes/deletion, refunds and disputes. The website does not consume live events while its billing mode is test. Do not accept live customers before the coordinated switch.

## Launch inventory

The current admin portal is the owner-approved source of truth. `scripts/reconcile-admin-launch-inventory.ts` previews differences by default; `--apply` synchronizes card metadata, saved retail/discount/cost, individual stock states and listing removals into the unused live database. It saves private before/approved snapshots, stops if customer billing activity exists or either catalog changes during preparation, preserves existing audit history, and verifies an exact match afterward. Removed listings remain removed; no customer records are copied. The readiness check uses the latest approved reconciliation manifest rather than the original migration's obsolete counts. Repeat reconciliation after further prelaunch admin edits.

The November 29 admin-approved reconciliation contains 28 listing records / 32 stock records: 31 available copies and one withdrawn copy belonging to a removed listing. The available stock includes one grail-only Topsun Charizard Blue Back #006, PSA 7, for the December 15 release at noon New York time. Saved pricing comes directly from the admin portal. No test users, orders, subscriptions, wallet balances, offers or fulfillment records were copied. Each reconciliation manifest records the approved source hash and counts; private snapshots preserve the exact before/after catalog.

`scripts/prepare-live-inventory.ts` previews by default and requires `--apply` for writes. It requires private source/live environment settings and the reviewed local snapshot, rejects overlapping database identities and unexpected stock, and stops when operational records already exist. Repeating a completed migration is read-only; it does not reset sold inventory. Use a new reviewed migration for future changes.

Grail stock is excluded from normal member deals, the homepage shelf and weekly member-deal email selection. Checkout and credit-only checkout both enforce the verified release window and active membership on the server.

## Private verification

`/api/internal/live-billing` requires the existing strong worker bearer token and runs only on Vercel production while customer billing remains in test mode. GET checks the live price, offer, portal, read permissions and isolated inventory; it returns no customer data or credentials. Account activation flags are returned only if the restricted key permits reading them.

POST accepts only `verify-and-expire-checkout` plus a UUID v4 request ID. It creates two unpaid live sessions ($99 standard first year, $89 with an additional $10 referral discount), immediately expires each, and never returns a checkout URL. No customer or subscription is created and no payment is completed. Setting `STRIPE_LIVE_STAGING_ENABLED=false` disables this probe. It is also unavailable after switching billing to live.

The code path for admin referral codes retains separate buyer-discount and affiliate-commission amounts. Discounts apply once, only to the membership product; card prices are unchanged. Rewards remain contingent on a verified first paid membership invoice, with reversal on relevant refund or dispute.

## Activation evidence and future testing

Before activation, the owner-approved current admin catalog was reconciled exactly into the separate live database. The live preflight passed, and two unpaid sessions verified the $99 first-year total and $89 total with a $10 referral offer; both expired without payment or customer creation. The Stripe dashboard showed Payments and Payouts active. All 23 focused billing, mode, referral-offer and credit checks passed. The deployed join page, checkout configuration and catalog were checked after activation. No settled live payment, paid webhook sequence or completed live fulfillment was exercised in this activation pass.

Use a separate test deployment and Stripe sandbox for repeatable payment/onboarding simulations; do not create token-priced real charges as a substitute for sandbox tests. Preserve mode isolation and do not copy test subscriptions, reward balances or paid status into production. Review the first genuine customer payment for webhook delivery, name transition, entitlement, order/credit records and receipts. The private staging probe is intentionally unavailable after live activation.

Shipping is a separate activation: test Shippo labels and the temporary receiving address must not be used for real orders. Confirm the production receiving/fulfillment address, packaging and coverage, and approve live shipping separately. Disable test-label automation before admitting live paid orders if live fulfillment is not ready.
