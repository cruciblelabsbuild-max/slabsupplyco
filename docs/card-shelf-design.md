# Shared card presentation

The public homepage shelf and member deals gallery use `LaunchShelfCard`. Individual card pages reuse `LaunchCardPrices` and `GradedCardImage`.

- Holder reference: the existing homepage hero slab. Use its cream face, fine inset outline, left-aligned coral microtype, grade below, and quiet brand mark at the upper right. Do not change the hero.
- One holder treatment for every grader. No position-based backdrop colors, grader-based borders, or alternating tilts. Card artwork retains its own colors.
- Product titles use title capitalization; Pokémon's official lowercase “ex” remains intact.
- No narrative excerpt, visible card count, or reference-price explanation on the shelves. Keep the “Why it’s on the shelf” link. Full narratives appear on the individual card page. Price research remains in server data, with no reference disclosure block on the card page.
- Keep the original side-by-side Retail / Member price / Your savings layout and subtle hover lift. The desktop gallery has three columns, including wide screens. Listing rows align artwork, metadata, titles, prices, narrative links, and bag buttons using shared grid rows. Never force titles into a single line or clip them.
- Apply the 8% discount and round member prices down to whole dollars in inventory data. Checkout uses that same stored price. Display savings rounded down to whole dollars; retain precise retail amounts and historical transaction totals.
- New checkout reservations include current totals in their identity so a price change replaces a stale open checkout safely.

Before shipping any changes to this presentation, visually review the homepage shelf, gallery, and individual card page at narrow mobile, tablet, normal desktop, and wide desktop widths. Check all 23 listings for text overflow, equal button positions within each row, uniform backdrop colors, unobscured artwork, and consistent display/checkout prices. Check the three-card bundle and long CGC grade labels specifically. Preserve filtering, sorting, live stock, per-copy bag identities, and existing sold inventory controls.
