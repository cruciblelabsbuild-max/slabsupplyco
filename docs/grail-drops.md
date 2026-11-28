# Member Grail drops

## Monthly discovery experience — November 27, 2026

The member page now presents one monthly discovery collection and one voting carousel, with no visible budget tiers. Existing candidate IDs, stored tiers, votes, optional price preferences and suggestions remain intact for operators and historical review. December's existing Neo Genesis Lugia selection headlines the reveal; no stock ownership, purchase eligibility, or confirmed inventory has been invented. November's historical features remain unchanged.

Releases use the 15th at noon America/New_York. `monthlyGrailRelease` handles Eastern daylight-saving offsets; `nextMonthlyGrailRelease` handles launch boundaries and December/January rollover. The operator schedule command defaults to this time and rejects other start times. Verified live inventory takes precedence over the next editorial reveal. Only verified, available stock can expose the existing bag purchase control.

First discovery opens a cream/coral/navy capsule into the existing `GradedCardImage` holder and collector narrative. Completion is saved per member, month and inventory slug in `ssc_grail_reveals`; the server supplies that history before rendering, so repeat visits show the card immediately without a capsule flash. Replay is optional. The reveal endpoint requires same-origin authenticated paid membership and validates the card against the displayed release. Reduced-motion preferences bypass the animation. Timers clean up on navigation and card changes.

“Remind me by email” uses the same persisted grail opt-in as Profile and the existing Resend queue, unsubscribe handling, membership checks, verified-stock checks and five-minute cron. It does not send an immediate email. The existing queue sends the upcoming-drop email and launch email only for confirmed, verified inventory. An editorial reveal does not fabricate a live-drop email. “Add to calendar” downloads the month’s actual confirmed release time, or the monthly noon-Eastern release calendar, as UTC in an ICS event with a 15-minute alert. No new email credential or external reminder vendor is needed.

Checks: date/DST/year boundaries, countdown zero, ICS identity/time/alert, existing voting and email tests, plus real database reveal persistence, duplicate-save protection, user isolation and email preference opt-in/opt-out. Database verification uses isolated disposable QA IDs and removes only its own rows; no messages are sent. Review the capsule, final holder, returning-member view and full carousel on desktop and narrow mobile before deployment.

New full-card scans (kept local; never trimmed): TCGdex `en/neo/neo1/9/high.webp`, `en/sv/sv03.5/199/high.webp`, and TCGplayer product 518861 (Pikachu with Grey Felt Hat). These are presentation assets only; original catalog records remain unchanged outside this grail experience.


Only the signed-in `/drops` page changes. Public pages, navigation, Member Home, subscriptions and checkout remain unchanged. The existing Neon database stores sourcing candidates, authenticated member interests, and verified drop schedules. Interest is separate from orders and inventory reservations.

The cycle follows America/New_York, including daylight-saving time and year rollover. Current-month confirmed inventory takes priority, otherwise the next scheduled drop appears. Interest always targets the following calendar month. Prior interests remain available to operators; they are never silently carried forward. Nine default sourcing candidates span three budget bands without individual quoted prices. A month-specific selection replaces those defaults.

No confirmed drop is seeded. Confirmed inventory must be actually sourced and verified, registered in the existing purchasable product catalog, and use its existing stock and server-owned prices. The 50-card review assortment is not evidence of sourced grail inventory. Do not promote it merely to fill the page. Scheduling a drop does not create inventory, block another listing, or modify checkout. Purchase controls on this page become available at release; inventory reservations and sold state use the existing shopping bag. Any truly exclusive future inventory should not be published elsewhere before release.

## Review interest

With the project’s server-side environment loaded:

```
npx tsx scripts/grails-admin.ts review 2026-12 > work/december-grail-interest.json
```

Exports active unique member counts by candidate, optional maximum-price aggregates, and submitted suggestions. Withdrawn interests are excluded. Prices are member preferences, not quotes, reservations or orders. Member IDs, creation/update timestamps and inactive records remain in `ssc_grail_interests` for authenticated operator/database review; no public popularity endpoint exists.

## Choose candidates

```
npx tsx scripts/grails-admin.ts candidates 2026-12 work/candidates.json
```

The input is an array of up to twelve objects with `id`, `name`, `set`, `grade`, `tier` and `image` (existing `/cards/*.webp` path). Grade is a sourcing target. No candidate price is accepted. Reusing an ID retains its interest history; use a new ID if the actual card or target grade changes. This operation replaces the month's active selection without deleting member interests. Default candidates can be disabled through `ssc_grail_candidates.active`.

## Promote sourced cards into a drop

```
npx tsx scripts/grails-admin.ts schedule 2026-12 work/verified-drop.json
```

Input fields: `sourceVerified: true`, `startsAt` and `endsAt` (ISO timestamps with timezone), and `inventorySlugs` (one to six existing purchasable, actually sourced card IDs). Only run after verifying ownership, card/grade/photography and current prices. Existing catalog fields supply name, image, set, grader, grade and prices; inventory supplies quantity (one slab) and availability. This creates a confirmed schedule, never an order or preorder. Interested members are not automatically charged, reserved, or allocated cards.

## Checks

`npm test` covers calendar boundaries, drop states and input validation. `npx tsx scripts/check-grail-interests.ts` checks real database persistence, concurrent duplicate saves, user isolation, price updates, withdrawal and month separation using disposable QA member IDs; it cleans up only those QA interests.

## Budget-band review experience (November 2026)

The user approved filling November’s editorial selection for design review. `monthlyGrailFeatures` in `lib/grail-selection.ts` contains Lugia PSA 8 ($1,395), Jungle Snorlax PSA 9 ($595), and Evolutions Charizard PSA 9 ($179), reusing the established catalog prices and photography. These are preview cards only, with no fabricated release time, ownership verification, available quantity, reservation, or checkout action. They disappear automatically after their configured month. A real verified current-month drop takes precedence. Stripe remains test-only.

Future sourcing candidates are grouped into `1000-plus`, `around-500`, and `200-under`. Each group has its own accessible carousel and independent position; votes remain saved when moving between slides. Members may vote for multiple cards, withdraw votes, and retain the existing price-preference and suggestion controls. Bands are sourcing budgets rather than guaranteed prices. The default selection has three options per band. Month-specific admin selections now accept up to twelve candidates and require a `tier` using one of those IDs; review exports include the budget band.

New artwork uses the same Pokémon TCG image source as the existing selection: Dragonite V #192 (`swsh7/192`), Charmander #168 (`sv3pt5/168`), Suicune V #GG38 (`swsh12pt5gg/GG38`). Cards without photographed slabs reuse the existing graded-card presentation. Sourcing bands were checked against grade-specific PriceCharting references on November 16, 2026: Dragonite V #192 Grade 9 (https://www.pricecharting.com/game/pokemon-evolving-skies/dragonite-v-192), Charmander #168 Grade 9 / PSA 10 (https://www.pricecharting.com/game/pokemon-scarlet-%26-violet-151/charmander-168), and Suicune V #GG38 Grade 9 (https://www.pricecharting.com/game/pokemon-crown-zenith/suicune-v-gg38). These estimates do not appear as individual candidate offers.

## Current discovery and voting presentation (November 27, 2026)

December's headline selection is the user-approved Neo Genesis Lugia PSA 8. It remains an editorial selection until real inventory is verified; the design does not enable purchasing preview stock.

The reveal uses the existing capsule artwork with a continuous 2-second opening, soft light and card arrival, with the letter fading in during the reveal. Artwork is aligned to the content's left edge in a 360px-wide stage using the shared holder’s .65 aspect ratio on desktop, with 40px above and 44px below the composition. The separate card heading and metadata are removed; the shared holder and letter carry the card identity, with an accessible hidden section heading. Standard site buttons sit at the right edge of the header, bottom-aligned with the introduction. The outlined discovery control becomes Replay reveal after discovery; the disabled inline countdown becomes the existing enabled purchase action for verified live stock. The repeated timeline sentence, standalone card metadata and under-ball instruction are removed. The complete letter fills a right-hand frame up to 640px wide, matching the shared holder’s height, with keyboard-accessible scrolling. A thin vertical rule separates card and letter on desktop. Narrow screens stack the header controls, card and full letter without the rule. The closed ball is vertically centered within the fixed card stage; the revealed holder stays in place. There is no preview or letter modal. Replay draws the card into the closing capsule over 1.4 seconds before allowing another reveal. Existing per-member reveal history and reduced-motion behavior remain intact.

The header countdown communicates the release timing without a duplicate timeline sentence. Monthly drops open on the 15th at noon Eastern. The separate email/calendar reminder block remains removed; existing profile email preferences, verified-release reminder processing and calendar endpoint remain available.

Voting now uses one native horizontal shelf, with three visible cards on desktop, two on tablet and a partial next card on phones. All candidates use the existing graded-card holder, with aligned vote actions, arrow/keyboard navigation and touch scrolling. Saved interests, suggestion forms, target-month validation and internal sourcing bands are preserved. The single heading reads “Which grail should we find next?” Repeated month/voting labels and supporting copy are removed.
