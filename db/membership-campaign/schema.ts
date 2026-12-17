/** Campaign state shares the existing billing database and user checkout locks. */
export const membershipCampaignSchema=`
CREATE TABLE IF NOT EXISTS ssc_membership_campaign_redemptions(user_id text PRIMARY KEY,code text NOT NULL CHECK(code='SLAB10'),checkout_id uuid NOT NULL UNIQUE REFERENCES ssc_checkouts(id),session_id text NOT NULL UNIQUE,membership_cents integer NOT NULL CHECK(membership_cents=8900),redeemed_at timestamptz NOT NULL DEFAULT now());
-- statement
CREATE OR REPLACE FUNCTION ssc_begin_membership_campaign_checkout(p_id uuid,p_user text,p_hash text,p_slugs text[],p_payload jsonb,p_expires bigint,p_credit integer) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE result jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('ssc-credit:'||p_user,0));
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user,0));
 IF p_payload->'metadata'->>'membership_campaign_code' IS DISTINCT FROM 'SLAB10' OR p_payload->'metadata'->>'membership' IS DISTINCT FROM 'founding-annual' OR p_payload->'metadata'->>'membership_cents' IS DISTINCT FROM '14900' OR p_payload->'metadata'->>'membership_discount_cents' IS DISTINCT FROM '6000' OR p_payload->'metadata'->>'membership_campaign_extra_cents' IS DISTINCT FROM '1000' OR p_payload->'metadata'->>'membership_base_discount_cents' IS DISTINCT FROM '5000' OR p_payload->'metadata'->>'referral_code' IS NOT NULL OR p_payload->'metadata'->>'referral_discount_cents' IS NOT NULL THEN RAISE EXCEPTION 'MEMBERSHIP_CAMPAIGN_CHANGED'; END IF;
 IF (p_payload->'metadata'->>'membership_campaign_expires_at')::bigint<>1798779600000 OR clock_timestamp()>=to_timestamp(1798779600) THEN RAISE EXCEPTION 'MEMBERSHIP_CAMPAIGN_EXPIRED'; END IF;
 IF EXISTS(SELECT 1 FROM ssc_membership_campaign_redemptions WHERE user_id=p_user) OR EXISTS(SELECT 1 FROM ssc_checkouts WHERE user_id=p_user AND status IN ('paid','refunded','conflict') AND payload->'metadata'->>'membership' IN ('founding-annual','annual','monthly') AND (payload->'metadata'->>'membership_cents')::integer>coalesce((payload->'metadata'->>'membership_discount_cents')::integer,0)) THEN RAISE EXCEPTION 'MEMBERSHIP_CAMPAIGN_INELIGIBLE'; END IF;
 IF p_payload->'metadata'->>'card_offer_code' IS NOT NULL THEN result:=ssc_begin_card_offer_checkout(p_id,p_user,p_hash,p_slugs,p_payload,p_expires,p_credit); ELSE result:=ssc_begin_credit_checkout(p_id,p_user,p_hash,p_slugs,p_payload,p_expires,p_credit); END IF;
 RETURN result;
END $$;
-- statement
CREATE OR REPLACE FUNCTION ssc_settle_membership_campaign_paid(p_id uuid,p_session text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE c ssc_checkouts;result text;redeemed_session text;
BEGIN
 SELECT * INTO c FROM ssc_checkouts WHERE id=p_id;
 IF NOT FOUND THEN RETURN 'missing'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('ssc-credit:'||c.user_id,0));
 IF c.payload->'metadata'->>'membership_campaign_code' IS DISTINCT FROM 'SLAB10' OR c.payload->'metadata'->>'membership_discount_cents' IS DISTINCT FROM '6000' THEN RAISE EXCEPTION 'MEMBERSHIP_CAMPAIGN_CHANGED'; END IF;
 result:=ssc_settle_credit_paid(p_id,p_session,true);
 IF result IN ('paid','conflict','refunded') THEN
  INSERT INTO ssc_membership_campaign_redemptions(user_id,code,checkout_id,session_id,membership_cents) VALUES(c.user_id,'SLAB10',p_id,p_session,8900) ON CONFLICT DO NOTHING;
  SELECT session_id INTO redeemed_session FROM ssc_membership_campaign_redemptions WHERE user_id=c.user_id;
  IF redeemed_session IS DISTINCT FROM p_session THEN RAISE EXCEPTION 'MEMBERSHIP_CAMPAIGN_ALREADY_REDEEMED'; END IF;
 END IF;
 RETURN result;
END $$;
`;
