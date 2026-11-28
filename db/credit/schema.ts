export const creditSchema=`
CREATE TABLE IF NOT EXISTS ssc_wallet_entries(id text PRIMARY KEY,user_id text NOT NULL,amount_cents integer NOT NULL CHECK(amount_cents<>0),reason text NOT NULL,source_id text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
-- statement
CREATE INDEX IF NOT EXISTS ssc_wallet_user ON ssc_wallet_entries(user_id);
-- statement
CREATE TABLE IF NOT EXISTS ssc_credit_spend(checkout_id uuid PRIMARY KEY REFERENCES ssc_checkouts(id),user_id text NOT NULL,amount_cents integer NOT NULL CHECK(amount_cents>0),status text NOT NULL CHECK(status IN ('held','posted','released')),created_at timestamptz NOT NULL DEFAULT now());
-- statement
CREATE TABLE IF NOT EXISTS ssc_credit_orders(checkout_id uuid PRIMARY KEY REFERENCES ssc_checkouts(id),order_id text NOT NULL UNIQUE,user_id text NOT NULL,snapshot jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
-- statement
CREATE TABLE IF NOT EXISTS ssc_referral_codes(user_id text PRIMARY KEY,code text NOT NULL UNIQUE CHECK(code ~ '^SLAB-[A-F0-9]{12}$'),created_at timestamptz NOT NULL DEFAULT now());
-- statement
CREATE TABLE IF NOT EXISTS ssc_referral_rewards(invitee_id text PRIMARY KEY,referrer_id text NOT NULL,code text NOT NULL REFERENCES ssc_referral_codes(code),invoice_id text NOT NULL UNIQUE,subscription_id text NOT NULL UNIQUE,charge_id text NOT NULL,paid_cents integer NOT NULL CHECK(paid_cents>0),membership_cents integer NOT NULL CHECK(membership_cents>0),amount_cents integer NOT NULL DEFAULT 3000 CHECK(amount_cents=3000),reversed_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),CHECK(invitee_id<>referrer_id));
-- statement
CREATE TABLE IF NOT EXISTS ssc_billing_worker_config(key text PRIMARY KEY,value text NOT NULL);
-- statement
CREATE OR REPLACE FUNCTION ssc_wallet_balance(p_user text,p_except uuid DEFAULT NULL) RETURNS bigint LANGUAGE sql STABLE AS $$
 SELECT coalesce((SELECT sum(amount_cents) FROM ssc_trade_credit WHERE user_id=p_user AND status='posted' AND currency='usd'),0)
 +coalesce((SELECT sum(amount_cents) FROM ssc_wallet_entries WHERE user_id=p_user),0)
 -coalesce((SELECT sum(amount_cents) FROM ssc_credit_spend WHERE user_id=p_user AND status='held' AND checkout_id IS DISTINCT FROM p_except),0)
$$;
-- statement
CREATE OR REPLACE FUNCTION ssc_begin_credit_checkout(p_id uuid,p_user text,p_hash text,p_slugs text[],p_payload jsonb,p_expires bigint,p_credit integer) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE c jsonb;prior ssc_checkouts;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('ssc-credit:'||p_user,0));
 SELECT * INTO prior FROM ssc_checkouts WHERE id=p_id FOR UPDATE;
 IF FOUND AND (prior.user_id<>p_user OR prior.cart_hash<>p_hash) THEN RAISE EXCEPTION 'CHECKOUT_IDENTITY'; END IF;
 IF FOUND AND prior.status='paid' THEN RETURN to_jsonb(prior); END IF;
 c:=ssc_begin_checkout_v2(p_id,p_user,p_hash,p_slugs,p_payload,p_expires);
 IF p_credit<0 OR p_credit<>coalesce((p_payload->'metadata'->>'credit_cents')::integer,0) OR p_credit>coalesce((p_payload->'metadata'->>'card_cents')::integer,0) THEN RAISE EXCEPTION 'INVALID_CREDIT'; END IF;
 IF p_credit>0 AND NOT EXISTS(SELECT 1 FROM ssc_credit_spend WHERE checkout_id=(c->>'id')::uuid) THEN
  IF ssc_wallet_balance(p_user)<p_credit THEN RAISE EXCEPTION 'CREDIT_CHANGED'; END IF;
  INSERT INTO ssc_credit_spend(checkout_id,user_id,amount_cents,status) VALUES((c->>'id')::uuid,p_user,p_credit,'held');
 END IF;
 RETURN c;
END $$;
-- statement
CREATE OR REPLACE FUNCTION ssc_settle_credit_paid(p_id uuid,p_session text,p_paid boolean) RETURNS text LANGUAGE plpgsql AS $$
DECLARE c ssc_checkouts;result text;amount integer;held ssc_credit_spend;
BEGIN
 SELECT * INTO c FROM ssc_checkouts WHERE id=p_id;
 IF NOT FOUND THEN RETURN 'missing'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('ssc-credit:'||c.user_id,0));
 SELECT * INTO c FROM ssc_checkouts WHERE id=p_id FOR UPDATE;
 amount:=coalesce((c.payload->'metadata'->>'credit_cents')::integer,0);
 SELECT * INTO held FROM ssc_credit_spend WHERE checkout_id=p_id FOR UPDATE;
 IF p_paid AND amount>0 AND (held.amount_cents IS DISTINCT FROM amount OR held.user_id<>c.user_id OR held.status='released') THEN RAISE EXCEPTION 'CREDIT_NOT_HELD'; END IF;
 result:=ssc_settle_paid_v2(p_id,p_session,p_paid);
 IF result='paid' AND amount>0 THEN
  INSERT INTO ssc_wallet_entries(id,user_id,amount_cents,reason,source_id) VALUES('spend:'||p_id,c.user_id,-amount,'purchase',p_session) ON CONFLICT DO NOTHING;
  UPDATE ssc_credit_spend SET status='posted' WHERE checkout_id=p_id;
 ELSIF result IN ('released','conflict','refunded') THEN UPDATE ssc_credit_spend SET status='released' WHERE checkout_id=p_id AND status='held'; END IF;
 RETURN result;
END $$;
-- statement
CREATE OR REPLACE FUNCTION ssc_pay_credit_order(p_id uuid,p_user text,p_hash text,p_slugs text[],p_payload jsonb,p_total integer,p_snapshot jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE c jsonb;result text;receipt text:='credit_'||p_id;
BEGIN
 IF p_total<1 OR (p_payload->'metadata'->>'membership_cents')::integer<>0 OR (p_payload->'metadata'->>'card_cents')::integer<>p_total THEN RAISE EXCEPTION 'INVALID_CREDIT_ORDER'; END IF;
 c:=ssc_begin_credit_checkout(p_id,p_user,p_hash,p_slugs,p_payload,extract(epoch FROM now())::bigint+2100,p_total);
 result:=ssc_settle_credit_paid((c->>'id')::uuid,receipt,true);
 IF result<>'paid' THEN RAISE EXCEPTION 'CARD_UNAVAILABLE'; END IF;
 INSERT INTO ssc_credit_orders(checkout_id,order_id,user_id,snapshot) VALUES((c->>'id')::uuid,receipt,p_user,p_snapshot) ON CONFLICT DO NOTHING;
 RETURN jsonb_build_object('id',receipt,'status',result);
END $$;
`;
