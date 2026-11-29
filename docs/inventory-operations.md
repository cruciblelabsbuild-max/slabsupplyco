# Inventory and collector notes

In Admin → Inventory, Adjust stock removes a selected quantity of unsold copies from sale or restores previously removed copies. Removed copies retain their unit identities and catalog records. Every adjustment records its operator, quantity, reason and affected units. No order, revenue or sold count is created. Sold copies and copies referenced by an open/creating checkout cannot be changed. Retries use the same request ID and cannot withdraw additional copies.

The server serializes stock changes with the same inventory row locks used by checkout. Removed stock is excluded from storefront listings and member-deal email selection, cannot enter a new checkout, and appears as unavailable in an existing bag. Pending payment processing must complete or expire before that copy can be withdrawn.

New import drafts use approved artwork and supplied card metadata to prepare a collector note through the server-side OpenAI connection. The default model is GPT-6.2 Sol; OPENAI_CARD_COPY_MODEL can override it. OPENAI_API_KEY is a production Secret in Vercel. Only public card details and artwork go to the writing service; response storage is disabled. Missing credentials or rejected output leave the listing in review. No generic template is substituted. The note can be reviewed and edited before publication and is not regenerated when the draft is published. Exact matches retain the existing listing’s note.

The uploaded Pikachu #088 note has a card-specific editorial correction based on the visible artwork. This correction changes no price or quantity.
