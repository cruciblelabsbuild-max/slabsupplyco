export const priceChecksSchema=[
`CREATE TABLE IF NOT EXISTS ssc_price_check_reviews(product_slug text PRIMARY KEY REFERENCES ssc_inventory(slug),enabled boolean NOT NULL DEFAULT false,discount_cents integer NOT NULL DEFAULT 0 CHECK(discount_cents>=0),minimum_cents integer NOT NULL DEFAULT 0 CHECK(minimum_cents>=0),revision integer NOT NULL DEFAULT 1,updated_by text NOT NULL,updated_at timestamptz NOT NULL DEFAULT now())`,
`CREATE TABLE IF NOT EXISTS ssc_price_check_offers(session_hash text NOT NULL,product_slug text NOT NULL REFERENCES ssc_inventory(slug),original_cents integer NOT NULL,discount_cents integer NOT NULL CHECK(discount_cents>0 AND discount_cents<=original_cents/20),final_cents integer NOT NULL CHECK(final_cents=original_cents-discount_cents AND final_cents>=50),retail_cents integer NOT NULL,review_revision integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',revealed_at timestamptz,PRIMARY KEY(session_hash,product_slug))`,
`CREATE TABLE IF NOT EXISTS ssc_price_check_events(id bigserial PRIMARY KEY,session_hash text NOT NULL,product_slug text NOT NULL,event text NOT NULL CHECK(event IN ('check','reveal')),qa boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now())`,
`CREATE TABLE IF NOT EXISTS ssc_price_check_review_audit(id bigserial PRIMARY KEY,product_slug text NOT NULL,actor_id text NOT NULL,previous_value jsonb,saved_value jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now())`,
`CREATE INDEX IF NOT EXISTS ssc_price_check_events_time ON ssc_price_check_events(created_at)`
];

/** Renew a stale browser quote atomically; a current quote keeps its original promise. */
export const writePriceCheckOfferSql=`
INSERT INTO ssc_price_check_offers AS existing
 (session_hash,product_slug,original_cents,discount_cents,final_cents,retail_cents,review_revision)
VALUES($1,$2,$3,$4,$5,$6,$7)
ON CONFLICT(session_hash,product_slug) DO UPDATE SET
 original_cents=EXCLUDED.original_cents,
 discount_cents=EXCLUDED.discount_cents,
 final_cents=EXCLUDED.final_cents,
 retail_cents=EXCLUDED.retail_cents,
 review_revision=EXCLUDED.review_revision,
 created_at=now(),expires_at=now()+interval '24 hours',revealed_at=NULL
WHERE existing.expires_at<=now()
 OR existing.original_cents<>EXCLUDED.original_cents
 OR existing.retail_cents<>EXCLUDED.retail_cents`;
