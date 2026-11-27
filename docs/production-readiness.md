# Customer production readiness

Audit started November 27, 2026. **Customer launch is blocked.** Vercel's “Production” deployment currently hosts the test application; that label does not mean billing, identity or fulfillment are live.

Run `npm run check:production` with the intended deployment environment. It reads local configuration, prints no secrets and exits nonzero for blockers. It never changes provider settings or records. “CONFIGURED” only means the relevant values are present in that environment; it does not certify provider verification, data isolation, delivery or live functionality. Local configuration is not evidence of Vercel's configuration.

## Completed in this preparation pass

- Added browser response protections against framing, MIME sniffing and unnecessary device access; removed the framework identification header.
- Public contact, waitlist and analytics submissions require an approved site origin, JSON objects and bounded actual request bytes. Missing or forged Content-Length no longer bypasses size limits.
- Added configuration checks that explicitly fail while live Stripe support remains unimplemented. Live-looking keys cannot make the report pass.
- Added missing email environment documentation. Existing-account error transfers are covered by regression checks; this is not proof of Google production OAuth behavior.
- Upgraded Next.js and its ESLint configuration to 16.4.6, Zod to 4.6.7 and vulnerable production transitive dependencies to patched releases. Updated the connector preview's record schemas for Zod 4 compatibility. The post-update `npm audit --omit=dev` reports zero known production dependency vulnerabilities as of this audit; this is not a guarantee against undiscovered vulnerabilities.
- Verification: 135 passing tests, six optional database tests skipped, scoped ESLint and production build pass. The readiness command intentionally exits nonzero while the live migration is incomplete. Provider dashboards, production Google OAuth, recovery and live transactions remain unverified.

## P0 — required before customer signup

### Identity and onboarding

1. Create/configure the Clerk production instance and custom domain; verify DNS, Google OAuth consent screen, authorized redirect URLs and Clerk's production checklist. Use production publishable and secret keys together. Remove development verification screens by using the production instance, not by hiding its notices.
2. Keep development identities separate. Inventory existing test users by exact provider ID in a private review; do not delete users by email patterns or grant paid membership because an identity exists. Decide which owner/admin identities to recreate in production. Do not carry the simple development admin password into customer production. Require strong administrator authentication and review `privateMetadata.tradeAdmin` permissions.
3. Verify first-time Google signup → payment → confirmation → member home. No membership animation/access before verified payment. Verify existing Google account and email/password signup transfer to sign-in, successful first-click sign-in, bag/trade intent preservation, canceled OAuth, expired session, sign-out, account deletion and password recovery. Use two separate owned accounts to verify cross-account denial.
4. Rotate provider secrets shared in chat before live launch. Store new credentials only in the appropriate deployment environment; keep preview/development pointed at separate services and databases. Do not rotate the unsubscribe signing key without a compatibility plan for previously issued links.

### Billing: coordinated code migration, not a key swap

Current `getStripe`, subscription lookup, customer metadata, price/coupon validation, checkout builders, activation, orders, webhook handling, shipping and email source guards enforce **test** records. These must be migrated together, with an explicit mode shared by all consumers. Preserve strict ownership and mode checks; do not remove `livemode` checks indiscriminately.

1. Use a distinct live Stripe account configuration, annual $149 USD price and product-scoped first-year $50-off coupon through December 31, 2026, New York time. Confirm actual checkout totals: first year $99, renewal $149. The current coupon is test-only.
2. Separate test/live customer IDs and payment/session/order records. Test paid sessions must never grant live entitlement or create live fulfillment. Preserve immutable historical order amounts and discount evidence.
3. Configure live Checkout success/cancel origins, customer portal and signed webhook endpoint/events. Exercise duplicate/reordered/delayed events, invalid signatures, replay, lost browser return, asynchronous payment and retries. Customer access follows a verified paid subscription, not the success URL.
4. Preserve the one-membership-per-user guard across concurrent tabs and purchases. An active member buying cards pays only for cards. Verify renewal, cancellation, failed payment, expired/unpaid subscription, refund/dispute and payment-method updates. Decide the entitlement and inventory-restock behavior for each event; do not infer it from email delivery.
5. Verify sales-tax obligations/configuration, shipping charges, customer receipts and business/payment descriptor. Review Stripe's live account activation and payout verification.

### Inventory and fulfillment

1. Create a dedicated customer database and separately isolate preview/test databases and email workers. Obtain a backup and demonstrate restoration before launch. Record migration and rollback steps. The presence of a database URL does not prove any of this.
2. Reconcile the launch catalog's actual quantities, specifications, image quality and owner-approved prices. Review sold/reserved stock and stale test reservations. Export exact test record IDs and dependencies for approval before cleanup; never truncate trades, orders, credit ledgers, offers, acceptance, shipment or audit tables.
3. Verify last-copy concurrent checkout, abandoned checkout expiry, successful payment removing stock, duplicate events, multi-card purchase, refund and return behavior. Never restore sold stock merely because a session expires after payment.
4. Replace/confirm the temporary Brooklyn test address before live shipments. Obtain live Shippo credentials, measured packing profiles, approved carriers and verified collectible coverage. Keep the explicit activation gates disabled until separately authorized. UPS declared value is not collectible insurance.
5. Verify trade approval and member acceptance in either order, saved return address, card count before offer, automatic label creation, retry/idempotency, uncertain provider response, tracking webhook authentication, inspection, revised offer, return and ledger issuance. Pending credit must remain unspendable. Do not purchase live labels as an audit test.
6. Configure real grail inventory and release schedule. Editorial preview cards are not purchasable stock. Verify release-time enforcement on the checkout API itself, monthly allocation limits and reminders for verified stock only; page visibility/countdowns alone are not purchase authorization.

### Email, operations and customer support

1. Verify Resend sending domain/DNS, sender addresses, webhook secret, suppression, bounce/complaint processing and support inbox routing. Supply the real business mailing address before customer-facing promotional launch. Keep test event sources isolated from the customer email worker; real Resend delivery is already possible from the deployed test experience.
2. Verify transactional messages for paid membership, orders, trade offers, labels, credit and cancellation against authoritative records. No premature confirmation or duplicate sends. Verify grail opt-in, unsubscribe and account deletion handling.
3. Check Vercel domain/TLS, preview access restrictions, scheduled-worker execution and secrets, deployment rollback, uptime/error alerts and monitoring for stuck payment reconciliation, unknown label purchase state, failed email outbox, pending trades and negative/inconsistent inventory. Route alerts to an operator.
4. Review public endpoints for abuse limits and upload safety (file signature/type/size, private downloads, spreadsheets and unsafe content). Verify that logs and analytics never retain passwords, tokens, payment details or unnecessary customer data. Test authenticated API ownership independently of hidden buttons.
5. Confirm privacy/terms accurately describe the live services, shipping/returns, promotion and renewal; verify working support contacts and account deletion/export/retention procedures. Preserve legally/operationally required financial and acceptance records when removing an identity.

## Launch evidence and release procedure

Record date, environment, verifier and result for each item above. A clean dependency audit, unit tests and build are necessary but cannot replace provider/dashboard checks or end-to-end verification.

1. Finish the live-mode code migration while keeping the test environment working.
2. Prepare live provider configuration and isolated data. Review the exact configuration and cleanup list before activation.
3. Run regression/build/security checks and the owned-account end-to-end matrix in the isolated prelaunch environment.
4. Activate live billing/shipping only with separate authorization; verify a controlled real transaction and refund under that authorization. Confirm webhook-driven access, inventory and receipts.
5. Launch with monitoring and rollback coverage. Do not declare readiness while this runbook has unresolved P0 items.
