# Member marketing campaigns

## Cadence

- Referral reminder: seven days after the first verified paid membership activation, then the same calendar date monthly. Month-end dates clamp to the last day and return to the original date the following month.
- Featured member deal: three days after paid membership activation, then every seven days, separately from referral reminders.
- Existing grail campaign timing and opt-in are unchanged.

The existing authenticated five-minute email worker collects these campaigns. Campaign preparation has a 45-second budget per scan, and these two campaigns drain after existing transactional and grail notices so newsletters do not hold up order or trade emails. A persisted deployment boundary excludes earlier occurrences. Only the current 24-hour occurrence is eligible; missed periods are not backfilled. A unique user/type/due-date outbox ID makes repeated or concurrent scans idempotent. Current active paid membership and a verified primary recipient are checked before sending.

## Content and selection

The referral email addresses the member by name and includes their actual persistent code, invite link and the $30 credit benefit. The code is verified against the active paid member again at send time. It does not claim a reward has already been earned.

The featured deal uses an available product from the real catalog, current saved retail/member prices, the complete existing collector narrative under “Why we chose it,” and two CTAs: “Buy [card]” and “Explore member deals.” The buy CTA enters the existing bag review for that specific available unit; it does not initiate or charge a payment. Both CTAs preserve their destination through sign-in.

The weekly feature is persisted in ssc_email_deal_features. Selection rotates available listings and avoids the previous four weeks when alternatives exist. Every send rechecks stock and prices. Sold-out products, absent descriptions and cards already purchased by that member are suppressed. No stock, discounts, narratives or sales records are invented for these campaigns. Email thumbnails are JPEG versions of existing catalog imagery; the public image endpoint accepts only canonical catalog slugs and reads approved local/database artwork.

## Preferences and delivery

The two new channels default to enabled for eligible paid members and have separate controls under Collector preferences. Existing grail preferences are preserved. Each email has a topic-specific signed unsubscribe link and one-click List-Unsubscribe headers. Old grail unsubscribe tokens remain valid and affect only grails. Essential membership/order/trade messages are unaffected. Suppression, bounce handling, source checks, retry leases and Resend idempotency remain shared with the existing system.

The existing configured business-address behavior is unchanged. No test shipping address is substituted. The Resend sending gate and preview/development no-send rules remain in force. Email delivery on Production is real even while Stripe remains in test mode.

## Verification

All 28 templates are checked as HTML and plaintext. A regression comparison confirms the 26 existing templates retain identical HTML, text and subjects. New tests cover cadence/month-end behavior, no historical catch-up, recipient eligibility, current stock, campaign expiry, scoped unsubscribe signatures, direct purchase/browse destinations, narrative and savings rendering. A rollback-only database test checks independent topic changes and outbox deduplication, with no persistent QA preferences or campaign messages. Offline HTML previews use an example name/code and an actual available catalog card; they are never enqueued or sent to members.
