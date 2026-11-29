export const affiliateSchema=`
CREATE TABLE IF NOT EXISTS ssc_affiliates(
 id uuid PRIMARY KEY, name text NOT NULL, email text NOT NULL DEFAULT '', commission_cents integer NOT NULL CHECK(commission_cents BETWEEN 0 AND 100000), created_at timestamptz NOT NULL DEFAULT now()
);
-- statement
CREATE TABLE IF NOT EXISTS ssc_affiliate_codes(
 code text PRIMARY KEY CHECK(code ~ '^[A-Z0-9][A-Z0-9-]{2,31}$' AND code NOT LIKE 'SLAB-%'), affiliate_id uuid NOT NULL REFERENCES ssc_affiliates(id), label text NOT NULL DEFAULT '', active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
-- statement
CREATE TABLE IF NOT EXISTS ssc_affiliate_commissions(
 invitee_id text PRIMARY KEY, code text NOT NULL REFERENCES ssc_affiliate_codes(code), affiliate_id uuid NOT NULL REFERENCES ssc_affiliates(id), invoice_id text NOT NULL UNIQUE, subscription_id text NOT NULL UNIQUE, charge_id text NOT NULL, paid_cents integer NOT NULL, membership_cents integer NOT NULL, amount_cents integer NOT NULL CHECK(amount_cents>=0), reversed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
-- statement
CREATE INDEX IF NOT EXISTS ssc_affiliate_commission_charge ON ssc_affiliate_commissions(charge_id);
-- statement
CREATE TABLE IF NOT EXISTS ssc_affiliate_payments(
 id uuid PRIMARY KEY, affiliate_id uuid NOT NULL REFERENCES ssc_affiliates(id), amount_cents integer NOT NULL CHECK(amount_cents>0), reference text NOT NULL, paid_on date NOT NULL, recorded_by text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
-- statement
CREATE TABLE IF NOT EXISTS ssc_affiliate_audit(
 id bigserial PRIMARY KEY, actor_id text NOT NULL, action text NOT NULL, detail jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
-- statement
ALTER TABLE ssc_affiliate_codes ADD COLUMN IF NOT EXISTS discount_cents integer NOT NULL DEFAULT 0 CHECK(discount_cents BETWEEN 0 AND 14850);
-- statement
ALTER TABLE ssc_affiliates DROP CONSTRAINT IF EXISTS ssc_affiliates_commission_cents_check, ADD CONSTRAINT ssc_affiliates_commission_cents_check CHECK(commission_cents BETWEEN 0 AND 100000);
-- statement
ALTER TABLE ssc_affiliate_commissions DROP CONSTRAINT IF EXISTS ssc_affiliate_commissions_amount_cents_check, ADD CONSTRAINT ssc_affiliate_commissions_amount_cents_check CHECK(amount_cents>=0);
`;
