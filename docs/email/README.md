# Member email system

Twenty-eight templates live in `lib/email/templates.ts`. Four reusable PNG graphic families and the raster export of the **existing** logo live in `public/email`. Product thumbnails are converted from the existing catalog photographs for email-client compatibility. No website logo source changes.

## Configuration

Set server-side Vercel **Production** secrets: `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `EMAIL_UNSUBSCRIBE_SECRET` (random 32+ characters), `EMAIL_SENDING_ENABLED=true`. Reuse `APP_URL`, `CRON_SECRET`, Clerk, Stripe, Shippo and inventory database configuration. Optional address configuration: `EMAIL_BUSINESS_MAILING_ADDRESS`. The owner explicitly deferred the mailing address during baseline setup; no shipping-test address is substituted and this is not a sending gate. Set the verified business mailing address before customer-facing promotional launch.

Senders default to `members@slabsupply.co`, `trades@slabsupply.co`, `orders@slabsupply.co`, `drops@slabsupply.co`; overrides `EMAIL_MEMBERS`, `EMAIL_TRADES`, `EMAIL_ORDERS`, `EMAIL_DROPS`. General contacts `EMAIL_HELLO`, `EMAIL_SUPPORT`, `EMAIL_DOMAIN`, `EMAIL_FROM_NAME` are configured. Reply-To matches each category. Incoming email stays with existing Google Workspace.

Preview/development never invoke delivery. Use a separate preview database for isolation: source business records in a shared production database are intentionally treated as real records by the production worker.

## Automation

`/api/internal/email` runs every five minutes with the existing `CRON_SECRET`. Payment/trade handlers also dispatch after business state has committed. Shipping worker dispatches after verified shipping updates. Email failures do not roll back business transactions. Committed source records are scanned from the saved activation boundary; historical members are not mass-emailed on installation.

- Membership welcome: verified initial paid Stripe invoice + owned active annual subscription; account creation, incomplete checkout and renewals do not trigger welcomes.
- Membership lifecycle: scheduled cancellation, actual ended access, paid annual renewal, and outstanding failed payment each have a distinct notice. Scheduled cancellation uses the actual paid-through date. Resolved payment failures are suppressed.
- Order: paid checkout + committed sold inventory + paid unrefunded charge.
- Orders: shipped and delivered notices require actual persisted carrier transit/delivery. Successful card-order refunds use the verified original charge, including combined card-and-membership checkout. Pending refunds never trigger a confirmation.
- Trades: submission, current initial/revised offer, information request, missing return address, accepted approved label, physical check-in, decline, finalized return decision, return transit/delivery, and posted credit each have contextual notices. Carrier movement and administrative receipt are distinct. Verified manually attached exception labels remain supported.
- Tickets: a newly committed request receives an acknowledgement; actual admin delivery receives the existing private-download notice.
- Member marketing: monthly referral reminders beginning day seven, and separate weekly featured member deals beginning day three. See [member-marketing.md](./member-marketing.md) for timing, selection, eligibility and preferences.
- Grails: confirmed source-verified inventory, upcoming 5–7-day window/live availability, paid member eligibility and explicit email opt-in; all checked again at send time. Already-purchased monthly grails are excluded. Editorial preview inventory never qualifies.

The existing site remains in Stripe/Shippo **test** mode. Email integration does not enable live payments or shipping. Email delivery itself is real Resend delivery on production. Business events in the deployed test experience therefore generate the corresponding real email to the signed-in verified recipient, as requested.

## Reliability and operations

Neon tables: `ssc_email_outbox`, `ssc_email_attempts`, `ssc_email_delivery`, `ssc_email_preferences`, `ssc_email_suppression`, `ssc_email_config`. The outbox stores source IDs, freezes the exact first send request, claims rows with leases and `SKIP LOCKED`, uses stable Resend idempotency keys, and records attempts/results. Temporary preparation/delivery failures back off. Failed/unknown sends approaching Resend's 24-hour idempotency boundary enter `review` rather than risking duplicates. Do not reset these blindly: reconcile the frozen idempotency key/provider message first.

Resend delivery webhooks verify the exact raw request, Svix HMAC, timestamp, and duplicate event ID. Delivery history is append-only by unique event ID; bounces/complaints/suppression block future sends to that address. Delivery delays remain handled by Resend. Provider acceptance is distinct from delivered status.

Useful checks:

```sql
SELECT type,status,count(*) FROM ssc_email_outbox GROUP BY type,status;
SELECT id,type,attempts,last_error FROM ssc_email_outbox WHERE status='review';
SELECT event_type,count(*) FROM ssc_email_delivery GROUP BY event_type;
```

Do not print stored message bodies or recipients in routine logs. These are customer data.

## Preferences and links

Profile → Collector preferences contains separate grail, weekly member-deal and monthly referral controls. Opt-out does not disable essential notices. Unsubscribe links are member-bound HMAC tokens; GET displays confirmation without changing state, POST supports one-click unsubscribe without sign-in. Keep the unsubscribe signing secret stable so old links remain valid.

Email member links pass through `/api/email/open`; unauthenticated visitors sign in and return to an allowlisted member destination. Label files retain existing owner/admin checks. Support mailto links are added to existing signed-in page footers with trade/order references.

Clerk authentication/security email behavior and Stripe-managed receipts are unchanged. Stripe’s existing test webhook receives paid invoices, failed payments, subscription updates/deletions, and successful refund lifecycle events. Account-level Stripe payment-failure/refund receipt settings cannot be confirmed through the webhook API; verify those in Stripe Dashboard before live billing launch. Google Workspace reply routing is user-provided infrastructure; category Reply-To is configured, but no inbound mailbox delivery was assumed from an outbound test.

## Validation

`npm test` includes all-template rendering, server-record trigger guards, negative payment/label/credit/promo cases, signature/timestamp/tamper checks, sending-environment gates, cancellation dates and safe return links. Controlled Resend deliveries use only `delivered+<template>@resend.dev`. Never test by generating fabricated paid/credit/shipping records for real members or sending promotional fixtures to member addresses.

## Action inventory

See [action-inventory.md](./action-inventory.md) for the complete 28-template mapping and intentionally excluded activities. Newly introduced notices start at the immutable `workflow_v2_started_at` boundary; the original welcome/cancellation boundary is preserved. No historical lifecycle activity is mass-emailed when this release is deployed. The five-minute recovery scan supplements immediate dispatch. Every message rechecks the actual record and current relevance before sending.

The membership artwork now reads **Your next find. Starts here.** The versioned `membership-v2.png` URL avoids stale artwork in email image caches. Email layout, type, colors, buttons, and footer are unchanged.
