# Website and Facebook ad measurement

Pixel: Slab Supply Co. Website (`2237922313734815`), owned by the Slab Supply Co. business portfolio.

The production website sends explicit PageView, ViewContent, AddToCart and InitiateCheckout events. Payment reporting uses Stripe-verified successful live checkouts plus the paid inventory record. Purchase and membership registration events use stable IDs, a durable queue and the existing billing worker. Stock conflicts, unpaid sessions, mismatched owners and test payments are excluded. Payment processing does not depend on Meta availability. No payment-card fields, account passwords, profile fields or trade uploads are sent to Meta.

Set `META_CONVERSIONS_ACCESS_TOKEN` privately in Vercel Production to enable server delivery. The browser pixel ID is public. `META_PIXEL_ENABLED=false` disables Meta tracking; previews and local development do not load it. Automatic history-state PageViews are disabled so private routes and manual navigation events are not tracked twice. Automatic event inference, automatic advanced matching and automatic page/product-detail collection are disabled in Meta.

## Ad tags

Use these URL parameters on each ad (not a different pixel per ad):

```
utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.id}}&utm_content={{ad.id}}&utm_term={{adset.id}}
```

These preserve a stable campaign, ad and ad-set identity. Until each ad has tags, Facebook click IDs identify Facebook traffic but cannot reliably distinguish individual ads in the site dashboard. Existing unpublished ad edits must be reviewed separately before publication.

## Admin reporting

Analytics → Ad sources & visitor journeys shows first-touch source and ad, device, visited pages, funnel stages, paid visits, and the last observed page for non-purchasing visits inactive for 30 minutes. This is an inferred exit, not an exact browser-close timestamp. Stage totals are independent: a shopper can skip the card detail or join page. New reporting starts at deployment; old records are not assigned invented sources. First-party reports and Meta attribution can differ because of attribution windows, browser protections and blockers.

## QA and privacy

Admin accounts and verified Jonathan/cruciblelabs QA logins are excluded. Visit `/?ssc_qa=1` before unsigned QA browsing to exclude that browser; `/?ssc_qa=0` removes that exclusion. Global Privacy Control and Do Not Track are honored. `/privacy?ads=off` disables measurement in the current browser. Private account, authentication, and payment-confirmation URLs do not emit pixel events. Confirmed purchases are delivered server-side without including checkout session IDs in the event payload or URL.

## Verification

Automated checks cover public-route restrictions, QA exclusions, bounded attribution, payment ownership/mode/status, stable event IDs, and non-destructive database migration. Verify browser events in Meta Test events after deployment. Use `utm_source=qa` for those explicit Meta browser checks so they stay out of first-party business reports; ordinary QA uses the full `ssc_qa=1` exclusion. Use Meta's test-event facility for server checks; do not create fake production purchases. A real paid-purchase test requires an actual customer-authorized transaction.

References: [Meta Pixel](https://developers.facebook.com/documentation/meta-pixel/reference), [Conversions API event parameters](https://developers.facebook.com/documentation/ads-commerce/conversions-api/parameters/server-event).
