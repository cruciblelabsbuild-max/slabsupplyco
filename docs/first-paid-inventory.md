# Bags and first-paid inventory

Bags are non-exclusive. The existing two-minute presence records and 30-second storefront refresh show only genuine recent activity from another bag; identities and bag contents are not exposed. A card can show both “In your bag” and “Also in another bag.” Sold stock takes precedence.

New checkouts use `ssc_begin_checkout_v2` and do not reserve stock. Verified successful payments use `ssc_settle_paid_v2`: sorted inventory row locks atomically award the entire order to the first reconciled paid checkout. Overlapping orders cannot partially claim stock or overwrite an earlier sale. Earlier deployments' outstanding stock reservations are honored until resolved.

If any unit is unavailable, the entire one-time card order is refunded. An annual membership purchased alongside the cards remains active. The losing checkout never reaches paid inventory status, fulfillment, purchase-confirmation emails, or member savings. Members see the conflict/refund in Orders; admins see it in the existing order review area.

`ssc_checkout_conflicts` preserves the conflicting units, refund ID/status, errors, and timestamps. Refunds use a fixed checkout-specific idempotency key and recover by persisted refund ID or Stripe metadata after lost responses. Pending/error refunds retry through webhook redelivery, inventory refresh, and the existing authenticated five-minute worker. Failed or conflicting external refunds remain visible for review; no duplicate refund is blindly issued.

Verification: `tests/checkout-conflict.test.ts`, rolled-back `tests/inventory-payment-db.test.ts` with `RUN_INVENTORY_DB_TEST=1`, and `scripts/check-inventory.ts` for isolated concurrent database claims and QA cleanup. Stripe sandbox refund/retry recovery was also exercised without live money or a customer account.
