# Shared card presentation

The public homepage shelf and member deals gallery use `LaunchShelfCard`. Individual card pages reuse `LaunchCardPrices` and `GradedCardImage`.

- Holder reference: the existing homepage hero slab. Use its cream face, fine inset outline, left-aligned readable Pokémon name, coral grade below, and existing slab mark at the upper right. Do not change the hero.
- Holders have a fixed aspect ratio and a flexible contained-artwork area so names and grades never push the card outside its frame. Preserve every card edge at all viewport widths.
- One holder treatment for every grader. No position-based backdrop colors, grader-based borders, or alternating tilts. Card artwork retains its own colors.
- Product titles use title capitalization; Pokémon's official lowercase “ex” remains intact.
- No narrative excerpt, visible card count, or reference-price explanation on the shelves. Keep the “Why it’s on the shelf” link. Full narratives appear on the individual card page. Price research remains in server data, with no reference disclosure block on the card page.
- Keep the original side-by-side Retail / Member price / Your savings layout and subtle hover lift. The desktop gallery has three columns, including wide screens. Listing rows align artwork, metadata, titles, prices, narrative links, and bag buttons using shared grid rows. Never force titles into a single line or clip them.
- Apply the 8% discount and round member prices down to whole dollars in inventory data. Checkout uses that same stored price. Display savings rounded down to whole dollars; retain precise retail amounts and historical transaction totals.
- New checkout reservations include current totals in their identity so a price change replaces a stale open checkout safely.

Before shipping any changes to this presentation, visually review the homepage shelf, gallery, and individual card page at narrow mobile, tablet, normal desktop, and wide desktop widths. Check all 23 listings for text overflow, equal button positions within each row, uniform backdrop colors, unobscured artwork, and consistent display/checkout prices. Check the three-card bundle and long CGC grade labels specifically. Preserve filtering, sorting, live stock, per-copy bag identities, and existing sold inventory controls.

## Scan quality review — November 27, 2026

Replaced enlarged low-resolution or dim source images for Charmander MEP 038, Mega Dragonite ex 271, Ivysaur 134, Snorlax 076, Wailord 016, Erika’s Tangela 743, and all three Japanese SVG starters. Full-card scans are contained, never cover-cropped; export quality is 95. Do not upscale thumbnails to substitute for a full-size scan.

Replacement sources:
- TCGdex full-size scans: `https://assets.tcgdex.net/en/me/mep/038/high.png`, `https://assets.tcgdex.net/en/me/me01/134/high.png`, `https://assets.tcgdex.net/ja/SM/SM10/076/high.webp`, `https://assets.tcgdex.net/ja/SV/SVG/050/high.webp`, `https://assets.tcgdex.net/ja/SV/SVG/051/high.webp`.
- Dragonite: `https://images.pokenomad.com/cards/en/ME02pt5/271-detail.webp`.
- Squirtle: `https://cardticker.kr/ci/589059/squirtle-052-049.jpg`.
- Wailord: `https://cardticker.kr/ci/573797/wailord-016-049.jpg`.
- Tangela official scan: `https://www.pokemon-card.com/assets/images/card_images/large/MC/050011_P_ERIKANOMONJIXYARA.jpg`.

For vintage cards with a solid yellow border (Pidgeot and Dark Gyarados), preserve the entire original scan. Color-based trimming mistakes the card border for removable background and cuts off the card. Re-exported these two images without trimming; their versioned URLs invalidate the cropped cached copies.
