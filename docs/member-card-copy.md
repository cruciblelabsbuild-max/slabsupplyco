# Member-deal and grail copy

Use this instruction for listing descriptions, preview copy, grail stories and letters, and generated promotional copy:

> Write in direct, specific collector language. Explain why the card is compelling through its Pokémon, artwork, set, era, grade, scarcity, collector demand, or member price. Never use “shelf” as a metaphor or refer to building, filling, displaying, or making room on a shelf.

Answer three questions: why this card is interesting, why this version or grade is notable, and why the member offering is compelling. Never invent population counts, scarcity, sales, demand, artist attribution, or artwork details. Use confirmed metadata when richer information is unavailable. Avoid putting a fixed discount or dollar amount into a narrative that would become stale when the administrator edits pricing.

`collectorCopyInstruction` in `lib/inventory-sourcing.ts` is the generation instruction. The automatic metadata-based generator follows it and rejects the prohibited metaphor. Both draft preparation and final publication use the current generator, including old unpublished imports. The current importer does not call a generative AI provider.

The 23 launch stories and preview notes use individually written, card-specific copy. A versioned copy-only database migration updates their stored descriptions and notes, preserving identities, saved prices, physical units, reservation states and historical records. The customer-facing story link is **Why we chose it**.

The December Lugia letter preserves the opening and closing paragraphs and uses the approved three revised middle paragraphs. Its centered modal is 780px wide at desktop sizes, limited to 88% of the viewport height, with internal scrolling and 16px / 1.7 body text. Featured desktop artwork is 350px wide with a 68px column gap. At mobile sizes, the countdown follows the monthly heading and precedes the artwork. Closed and revealed states share the same grid and footprint.
