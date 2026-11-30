# Members and paid-signup alerts

The authenticated admin portal includes Members at `/trade-admin/members`. The page and `/api/admin/members` require the existing `tradeAdmin` role; signing in alone does not grant access. Responses are not cached. No new admin permissions are granted by this feature.

The directory reads the selected billing environment's real Stripe subscriptions. It checks the annual membership price, billing mode, phase, account ownership and paid invoice or previously verified activation. Account registrations and incomplete/unpaid initial checkouts are excluded. It shows name, email, status, joined date, renewal/end date and the membership-only first payment, with search, refresh and pagination. Rows are grouped by account, with the newest subscription taking precedence. Canceled and past-due members with paid history remain visible with their current status. Saved addresses and card details are not returned.

After a successful initial live membership invoice, the existing email webhook/recovery workflow queues `admin_member_joined` for `EMAIL_HELLO` (default `hello@slabsupply.co`). Its deterministic ID is `admin-membership:<subscription ID>`. The shared durable outbox, delivery lease, suppression checks, retry handling and Resend idempotency prevent duplicate alerts from repeated events. Renewals, zero-value invoices, unpaid signups and sandbox payments do not create this alert. Membership and customer ownership are reverified at delivery. An invoice containing card purchases displays only its actual membership allocation in the alert.

The template uses the existing logo, membership graphic, typography, cream/navy palette, detail rows and CTA. The link leads to the protected Members page. It contains no marketing unsubscribe controls and does not alter the member's welcome email.

The `admin_member_alerts_started_at` email configuration value was initialized before deployment on November 29, 2026. Older activity is not backfilled. No QA member, payment or real signup email was created to verify the feature; tests use controlled fixtures.
