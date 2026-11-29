# Affiliate referrals

Admin → Referrals → Affiliates manages marketing partners separately from members’ $30 store-credit referrals.

## Admin workflow

1. Add an affiliate with a name, optional business contact email, fixed USD commission per first paid membership, and initial code.
2. Add more codes for campaigns as needed. Copy an invite link, or share the code for entry during enrollment. Codes are case-insensitive, 3–32 letters/numbers/hyphens; `SLAB-` remains reserved for member referral codes.
3. See verified paid referrals, gross commissions, reversals, payments recorded, and the balance for each affiliate. Code-level paid referral counts and recent commission/payment histories support reconciliation.
4. Pay the affiliate outside the website, then record the amount, date and payment reference. This records a payment; it never transfers money. The admin navigation badge includes affiliates with a positive balance.
5. Pause codes to prevent their use in new checkouts. Existing accepted checkouts retain attribution. Edit a partner’s rate to change future commissions; existing commissions retain their snapshot.

## Attribution and accounting

One code is attached to enrollment and the Stripe subscription, including membership purchased alongside cards. The chosen code survives the existing Google/sign-in enrollment flow. An affiliate code does not discount the new member’s subscription and does not generate member store credit.

Only a verified first, successful, USD membership payment earns a commission. The shared billing verifier checks the configured Stripe mode, actual paid invoice, annual membership price, account ownership, initial membership fee, prior paid membership invoices, and actual charge/refund/dispute status. Renewals, unpaid checkouts and abandoned signups earn nothing. The commission uses the partner rate when the verified payment is recorded. There is no attribution backfill or click/view tracking.

The member referral and affiliate ledgers share an invitee lock and exclude one another. Unique invitee, invoice and subscription constraints make webhook/scanner retries idempotent. Affiliate commissions never enter a member’s spendable-credit ledger.

Refunds affecting the membership payment, and charge disputes, reverse the commission. A refund limited to the card-purchase portion of a combined checkout does not reverse it. Reversals of already-paid commissions produce a negative carry-forward balance; historical payments are retained. A reversal is conservative and is not automatically reinstated after a won dispute.

Manual payment recording locks the partner balance and rejects amounts above net unpaid commissions. A client-generated request ID prevents duplicate payment entries after retries. Reversal processing takes the same partner lock. Payment references, dates and recording administrator are persisted. Partner/code mutations have an administrator audit trail. Financial histories are retained rather than deleted.

## Storage and access

`ssc_affiliates`, `ssc_affiliate_codes`, `ssc_affiliate_commissions`, `ssc_affiliate_payments`, and `ssc_affiliate_audit` reside in the configured inventory database. Test/live database isolation follows the existing Stripe mode. No real partners or QA commissions are seeded.

The page and every API operation require existing administrator authorization. Writes also require same-origin requests, bounded JSON and validated values. Responses are private/no-store. No payout provider credentials or bank information are collected.

## Verification

Unit coverage exercises code namespaces, amount/date validation, and affiliate attribution through the existing paid-invoice verifier. Rollback-only database tests cover commission deduplication, rate snapshots, member-reward exclusion, idempotent manual payments, overspend prevention and reversal carry-forward, alongside existing credit regression tests. No actual affiliate payment or customer email is sent during verification.

Live commission processing still depends on completing the existing live Stripe activation; this feature does not switch checkout from test to live.
