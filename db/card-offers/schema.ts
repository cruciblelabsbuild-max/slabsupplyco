export const cardOffersSchema=`
CREATE TABLE IF NOT EXISTS ssc_card_offers(code text PRIMARY KEY CHECK(code ~ '^[A-Z0-9][A-Z0-9-]{2,31}$' AND code NOT LIKE 'SLAB-%'),label text NOT NULL DEFAULT '',percent_bps integer NOT NULL CHECK(percent_bps BETWEEN 1 AND 9900),cap_cents integer NOT NULL CHECK(cap_cents BETWEEN 1 AND 100000000),expires_at timestamptz,max_uses integer CHECK(max_uses BETWEEN 1 AND 1000000),per_member_limit integer NOT NULL DEFAULT 1 CHECK(per_member_limit BETWEEN 1 AND 1000000),first_order_only boolean NOT NULL DEFAULT true,active boolean NOT NULL DEFAULT true,revision integer NOT NULL DEFAULT 1,created_by text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
-- statement
CREATE TABLE IF NOT EXISTS ssc_card_offer_claims(checkout_id uuid PRIMARY KEY REFERENCES ssc_checkouts(id),code text NOT NULL REFERENCES ssc_card_offers(code),user_id text NOT NULL,discount_cents integer NOT NULL CHECK(discount_cents>0),revision integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
-- statement
CREATE INDEX IF NOT EXISTS ssc_card_offer_claim_code ON ssc_card_offer_claims(code,user_id);
-- statement
CREATE TABLE IF NOT EXISTS ssc_card_offer_audit(id bigserial PRIMARY KEY,code text NOT NULL,actor_id text NOT NULL,detail jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
-- statement
CREATE OR REPLACE FUNCTION ssc_card_offer_namespace() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('ssc-offer-code:'||NEW.code,0));
 IF NEW.code='SLAB10' THEN RAISE EXCEPTION 'OFFER_CODE_EXISTS'; END IF;
 IF TG_TABLE_NAME='ssc_card_offers' AND EXISTS(SELECT 1 FROM ssc_affiliate_codes WHERE code=NEW.code) OR TG_TABLE_NAME='ssc_affiliate_codes' AND EXISTS(SELECT 1 FROM ssc_card_offers WHERE code=NEW.code) THEN RAISE EXCEPTION 'OFFER_CODE_EXISTS'; END IF;
 RETURN NEW;
END $$;
-- statement
DROP TRIGGER IF EXISTS ssc_card_offer_namespace_check ON ssc_card_offers;
-- statement
CREATE TRIGGER ssc_card_offer_namespace_check BEFORE INSERT OR UPDATE OF code ON ssc_card_offers FOR EACH ROW EXECUTE FUNCTION ssc_card_offer_namespace();
-- statement
DROP TRIGGER IF EXISTS ssc_affiliate_offer_namespace_check ON ssc_affiliate_codes;
-- statement
CREATE TRIGGER ssc_affiliate_offer_namespace_check BEFORE INSERT OR UPDATE OF code ON ssc_affiliate_codes FOR EACH ROW EXECUTE FUNCTION ssc_card_offer_namespace();
-- statement
CREATE OR REPLACE FUNCTION ssc_validate_card_offer(p_user text,p_hash text,p_payload jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE offer ssc_card_offers;v_code text:=p_payload->'metadata'->>'card_offer_code';gross integer;discount integer;used integer;member_used integer;existing_id uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('ssc-credit:'||p_user,0));
 SELECT * INTO offer FROM ssc_card_offers WHERE ssc_card_offers.code=v_code FOR UPDATE;
 IF NOT FOUND OR NOT offer.active OR offer.expires_at<=now() THEN RAISE EXCEPTION 'CARD_OFFER_UNAVAILABLE'; END IF;
 gross:=(p_payload->'metadata'->>'card_original_cents')::integer;discount:=(p_payload->'metadata'->>'card_discount_cents')::integer;
 IF gross IS NULL OR gross<1 OR discount IS NULL OR discount<1 OR discount<>least(offer.cap_cents,floor(gross::numeric*offer.percent_bps/10000)::integer) OR (p_payload->'metadata'->>'card_cents')::integer IS DISTINCT FROM gross-discount OR (p_payload->'metadata'->>'card_offer_revision')::integer IS DISTINCT FROM offer.revision THEN RAISE EXCEPTION 'CARD_OFFER_CHANGED'; END IF;
 SELECT id INTO existing_id FROM ssc_checkouts WHERE user_id=p_user AND cart_hash=p_hash AND status IN ('creating','open');
 IF offer.first_order_only AND EXISTS(SELECT 1 FROM ssc_checkouts c WHERE c.user_id=p_user AND cardinality(c.slugs)>0 AND c.status IN ('paid','refunded') AND NOT EXISTS(SELECT 1 FROM ssc_checkout_conflicts f WHERE f.checkout_id=c.id)) THEN RAISE EXCEPTION 'CARD_OFFER_FIRST_ORDER'; END IF;
 SELECT count(*)::integer,count(*) FILTER(WHERE r.user_id=p_user)::integer INTO used,member_used FROM ssc_card_offer_claims r JOIN ssc_checkouts c ON c.id=r.checkout_id WHERE r.code=v_code AND c.id IS DISTINCT FROM existing_id AND c.status IN ('creating','open','paid','refunded') AND NOT EXISTS(SELECT 1 FROM ssc_checkout_conflicts f WHERE f.checkout_id=c.id);
 IF offer.max_uses IS NOT NULL AND used>=offer.max_uses OR member_used>=offer.per_member_limit THEN RAISE EXCEPTION 'CARD_OFFER_LIMIT'; END IF;
END $$;
-- statement
CREATE OR REPLACE FUNCTION ssc_begin_card_offer_checkout(p_id uuid,p_user text,p_hash text,p_slugs text[],p_payload jsonb,p_expires bigint,p_credit integer) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE c jsonb;
BEGIN
 IF cardinality(p_slugs)<1 THEN RAISE EXCEPTION 'CARD_OFFER_NO_CARDS'; END IF;
 PERFORM ssc_validate_card_offer(p_user,p_hash,p_payload);
 c:=ssc_begin_credit_checkout(p_id,p_user,p_hash,p_slugs,p_payload,p_expires,p_credit);
 INSERT INTO ssc_card_offer_claims(checkout_id,code,user_id,discount_cents,revision) VALUES((c->>'id')::uuid,p_payload->'metadata'->>'card_offer_code',p_user,(p_payload->'metadata'->>'card_discount_cents')::integer,(p_payload->'metadata'->>'card_offer_revision')::integer) ON CONFLICT DO NOTHING;
 RETURN c;
END $$;
-- statement
CREATE OR REPLACE FUNCTION ssc_pay_card_offer_credit_order(p_id uuid,p_user text,p_hash text,p_slugs text[],p_payload jsonb,p_total integer,p_snapshot jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE result jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('ssc-credit:'||p_user,0));
 IF EXISTS(SELECT 1 FROM ssc_credit_orders o JOIN ssc_checkouts c ON c.id=o.checkout_id WHERE o.order_id='credit_'||p_id AND o.user_id=p_user AND c.cart_hash=p_hash AND c.status='paid') THEN RETURN jsonb_build_object('id','credit_'||p_id,'status','paid'); END IF;
 IF cardinality(p_slugs)<1 THEN RAISE EXCEPTION 'CARD_OFFER_NO_CARDS'; END IF;
 PERFORM ssc_validate_card_offer(p_user,p_hash,p_payload);
 result:=ssc_pay_credit_order(p_id,p_user,p_hash,p_slugs,p_payload,p_total,p_snapshot);
 INSERT INTO ssc_card_offer_claims(checkout_id,code,user_id,discount_cents,revision) SELECT checkout_id,p_payload->'metadata'->>'card_offer_code',p_user,(p_payload->'metadata'->>'card_discount_cents')::integer,(p_payload->'metadata'->>'card_offer_revision')::integer FROM ssc_credit_orders WHERE order_id=result->>'id' ON CONFLICT DO NOTHING;
 RETURN result;
END $$;
`;
