# Admin card pricing

Open `/trade-admin`, sign in with the existing admin account, then choose **Card pricing**. Direct link: `/trade-admin/pricing`.

Each launch listing has a retail dollar input, a discount percentage input, a member-price preview, a savings preview, and its own Save button. Search by card name or grade. Searching preserves unsaved row edits. A save affects all copies of a listing. Retail is whole dollars; discounts support two decimal places. Member price is the discounted retail price rounded down to the nearest dollar. A member price below $1 is rejected.

Saved prices live in `ssc_card_prices`; deployments never overwrite them. `ssc_card_price_history` records the previous value, saved value, administrator, and timestamp. Revision checks reject stale saves from another tab. No new admin permission is introduced: the existing server-owned `privateMetadata.tradeAdmin === true` is required, and save requests also require the same origin.

The homepage shelf, member deals, individual card pages, enrollment card summaries, bag, and checkout resolve the same stored prices. New page requests read current prices; open storefronts and bags refresh prices with the existing inventory poll every 30 seconds and on focus/navigation. Checkout always reloads prices server-side, and its cart identity includes the current totals. A newly requested checkout replaces a stale open checkout safely. An already-open Stripe payment page keeps its reserved price until it expires or is replaced; paid orders retain their historical snapshots.

When a listing has no saved override, its launch inventory retail and 8% discount are used. Retail, member prices, and displayed savings use whole dollars. Price research stays in the inventory source and does not appear on customer card pages.

Validation covers custom discount arithmetic, invalid values, all-copy propagation, bag totals, Stripe line items, and historical snapshot separation. The opt-in database test (`RUN_PRICING_DB_TEST=1`) exercises the actual save, stale revision rejection, and audit insertion in a transaction deliberately rolled back. It does not leave changed customer prices or QA records.
