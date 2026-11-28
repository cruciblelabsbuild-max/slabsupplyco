# Referrals and store credit

Membership settings shows each active paid member a persistent random referral code and an invite link. New members enter it during enrollment; it survives the sign-in redirect in browser session storage and is attached to the server-owned Stripe checkout and subscription. It is separate from the $99 first-year membership discount.

The referrer receives $30 only after a verified initial annual membership payment. The processor checks the subscription, configured annual price, environment, customer ownership, actual paid charge, earlier membership invoices and refund/dispute state. A unique invitee/invoice/subscription reward and immutable wallet entry prevent duplicate rewards. Self-referrals are rejected. Refunds affecting the membership portion or payment disputes reverse the reward once; refunding only cards does not.

Stripe invoice and completed-checkout webhooks handle the reward. The authenticated five-minute billing worker recovers missed events. The existing test webhook includes charge.refunded and charge.dispute.created in addition to checkout/invoice events. Refund and referral events must also be configured on any future live endpoint.

Posted trade credit and referral rewards share the spendable wallet. Pending trade credit is excluded. Card checkout defaults to using available credit, with an opt-out. It never pays membership fees. Partial credit reduces actual card line amounts sent to Stripe; the final cash balance remains at least Stripe's $0.50 minimum unless entirely covered. Full-credit orders commit the debit, inventory sale and order receipt in one transaction without a Stripe checkout. A saved complete US shipping address is required for full-credit orders. Replaying the same order returns its receipt. Orders appear in member history and the existing admin fulfillment queue.

Credit is held during a Stripe checkout to prevent double spending. Expired/canceled or conflicting checkouts release the hold. Successful payment debits once after inventory settlement. Full refunds restore applied credit once. Credit-only refunds return credit, not a bank refund, and require the existing admin authorization and confirmation. Refunds never automatically restock a physical card.

## Deployment boundary

This release retains the existing Stripe test mode. Live keys are inactive. Mode-aware code supports separate live keys, customer identifiers, webhook secret, annual price, portal configuration and an isolated live database; billingConfig requires explicit STRIPE_LIVE_ACTIVATION_APPROVED=true before live checkout becomes available. No test balances or orders are transferred to that database. Shippo live activation is separate and unchanged.

## Verification

- Unit fixtures cover unpaid/renewal/wrong-owner/wrong-environment/refunded/disputed referral rejection, source-charge retrieval, payment allocation and tampered credit amounts.
- Test-database transactions verify one-time referral reward/reversal, credit-only order replay, overspend prevention, inventory removal and one-time credit refund. Each QA transaction rolls back; no QA customer/trade/order records remain.
- Stripe test API accepted a two-card partial-credit checkout including a zero-cash line and the correct remaining charge. The unpaid session was expired and its disposable customer deleted; no payment or email was sent.
- A complete browser signup/payment and a real live payment have not been run for this release. Those are distinct from the provider request and database checks above.
