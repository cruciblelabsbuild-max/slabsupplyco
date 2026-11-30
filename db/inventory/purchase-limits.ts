/** Quota holds are per member, never stock reservations. Existing paid orders are included. */
export const purchaseLimitsSchema = `
CREATE TABLE IF NOT EXISTS ssc_purchase_limit_settings(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),deal_cards integer NOT NULL DEFAULT 5 CHECK(deal_cards BETWEEN 1 AND 100));
-- statement
INSERT INTO ssc_purchase_limit_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
-- statement
CREATE TABLE IF NOT EXISTS ssc_purchase_limit_changes(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor_id text NOT NULL,previous_limit integer NOT NULL,new_limit integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
-- statement
ALTER TABLE ssc_checkouts ADD COLUMN IF NOT EXISTS paid_at timestamptz;
-- statement
CREATE TABLE IF NOT EXISTS ssc_purchase_limit_items(checkout_id uuid NOT NULL REFERENCES ssc_checkouts(id),slug text NOT NULL,product_slug text NOT NULL,channel text NOT NULL,drop_month text,physical_count integer NOT NULL CHECK(physical_count>0),PRIMARY KEY(checkout_id,slug));
-- statement
CREATE INDEX IF NOT EXISTS ssc_purchase_limit_member ON ssc_checkouts(user_id,status,paid_at);
-- statement
CREATE OR REPLACE FUNCTION ssc_purchase_limit_snapshot(p_slugs text[],p_at timestamptz)
RETURNS TABLE(slug text,product_slug text,channel text,drop_month text,physical_count integer) LANGUAGE sql STABLE AS $$
 SELECT requested.slug,coalesce(u.product_slug,requested.slug),
 CASE WHEN d.drop_month IS NOT NULL OR p.card->>'saleChannel'='grail' THEN 'grail' ELSE 'member' END,
 d.drop_month,greatest(1,coalesce((p.card->>'physicalCount')::integer,1))
 FROM unnest(p_slugs) requested(slug)
 LEFT JOIN ssc_catalog_units u ON u.slug=requested.slug
 LEFT JOIN ssc_catalog_products p ON p.slug=u.product_slug
 LEFT JOIN LATERAL (SELECT gc.drop_month FROM ssc_grail_drop_cards gc JOIN ssc_grail_drops gd ON gd.month=gc.drop_month
 WHERE gc.inventory_slug=requested.slug AND gd.starts_at<=p_at AND (gd.ends_at IS NULL OR gd.ends_at>p_at)
 ORDER BY gd.starts_at DESC LIMIT 1) d ON true
$$;
-- statement
CREATE OR REPLACE FUNCTION ssc_check_purchase_limits(p_id uuid,p_user text,p_slugs text[]) RETURNS void LANGUAGE plpgsql AS $$
DECLARE max_deals integer;requested_deals integer;used_deals integer;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_user,0));
 IF cardinality(p_slugs)=0 THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM ssc_purchase_limit_snapshot(p_slugs,now()) GROUP BY product_slug HAVING count(*)>1)
 OR EXISTS(SELECT 1 FROM ssc_purchase_limit_snapshot(p_slugs,now()) n JOIN ssc_purchase_limit_items i ON i.product_slug=n.product_slug
 JOIN ssc_checkouts c ON c.id=i.checkout_id WHERE c.user_id=p_user AND c.id<>p_id AND
 (c.status IN ('creating','open') OR c.status='paid' AND coalesce(c.paid_at,c.created_at)>now()-interval '30 days'))
 THEN RAISE EXCEPTION 'PURCHASE_LIMIT_REPEAT'; END IF;
 IF EXISTS(SELECT 1 FROM ssc_purchase_limit_snapshot(p_slugs,now()) WHERE channel='grail' AND drop_month IS NULL)
 THEN RAISE EXCEPTION 'PURCHASE_LIMIT_GRAIL_UNAVAILABLE'; END IF;
 IF EXISTS(SELECT 1 FROM ssc_purchase_limit_snapshot(p_slugs,now()) WHERE channel='grail' GROUP BY drop_month HAVING count(*)>1)
 OR EXISTS(SELECT 1 FROM ssc_purchase_limit_snapshot(p_slugs,now()) n JOIN ssc_purchase_limit_items i ON i.drop_month=n.drop_month AND i.channel='grail'
 JOIN ssc_checkouts c ON c.id=i.checkout_id WHERE n.channel='grail' AND c.user_id=p_user AND c.id<>p_id AND c.status IN ('creating','open','paid'))
 THEN RAISE EXCEPTION 'PURCHASE_LIMIT_GRAIL'; END IF;
 SELECT deal_cards INTO STRICT max_deals FROM ssc_purchase_limit_settings WHERE singleton;
 SELECT coalesce(sum(physical_count),0) INTO requested_deals FROM ssc_purchase_limit_snapshot(p_slugs,now()) WHERE channel='member';
 SELECT coalesce(sum(i.physical_count),0) INTO used_deals FROM ssc_purchase_limit_items i JOIN ssc_checkouts c ON c.id=i.checkout_id
 WHERE i.channel='member' AND c.user_id=p_user AND c.id<>p_id AND
 (c.status IN ('creating','open') OR c.status='paid' AND coalesce(c.paid_at,c.created_at)>now()-interval '30 days');
 IF requested_deals>0 AND requested_deals+used_deals>max_deals THEN RAISE EXCEPTION 'PURCHASE_LIMIT_DEALS:%',max_deals; END IF;
END $$;
-- statement
CREATE OR REPLACE FUNCTION ssc_purchase_limit_before_checkout() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN PERFORM ssc_check_purchase_limits(NEW.id,NEW.user_id,NEW.slugs);
 ELSIF NEW.status='paid' AND OLD.status<>'paid' THEN NEW.paid_at:=coalesce(NEW.paid_at,now()); END IF;
 RETURN NEW;
END $$;
-- statement
CREATE OR REPLACE FUNCTION ssc_purchase_limit_after_checkout() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO ssc_purchase_limit_items SELECT NEW.id,s.* FROM ssc_purchase_limit_snapshot(NEW.slugs,now()) s ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
-- statement
DROP TRIGGER IF EXISTS ssc_purchase_limit_before ON ssc_checkouts;
-- statement
CREATE TRIGGER ssc_purchase_limit_before BEFORE INSERT OR UPDATE OF status ON ssc_checkouts FOR EACH ROW EXECUTE FUNCTION ssc_purchase_limit_before_checkout();
-- statement
DROP TRIGGER IF EXISTS ssc_purchase_limit_after ON ssc_checkouts;
-- statement
CREATE TRIGGER ssc_purchase_limit_after AFTER INSERT ON ssc_checkouts FOR EACH ROW EXECUTE FUNCTION ssc_purchase_limit_after_checkout();
-- statement
INSERT INTO ssc_purchase_limit_items SELECT c.id,s.* FROM ssc_checkouts c CROSS JOIN LATERAL ssc_purchase_limit_snapshot(c.slugs,coalesce(c.paid_at,c.created_at)) s WHERE c.status IN ('paid','creating','open') ON CONFLICT DO NOTHING;
`;
