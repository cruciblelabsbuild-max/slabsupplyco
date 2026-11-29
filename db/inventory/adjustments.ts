export const adjustmentSchema=`
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='ssc_inventory'::regclass AND conname='ssc_inventory_status_check' AND pg_get_constraintdef(oid) LIKE '%withdrawn%') THEN
  ALTER TABLE ssc_inventory DROP CONSTRAINT IF EXISTS ssc_inventory_status_check;
  ALTER TABLE ssc_inventory ADD CONSTRAINT ssc_inventory_status_check CHECK(status IN ('available','reserved','sold','withdrawn'));
 END IF;
END $$;
-- statement
CREATE TABLE IF NOT EXISTS ssc_inventory_adjustments(
 request_id uuid PRIMARY KEY,actor_id text NOT NULL,product_slug text NOT NULL REFERENCES ssc_catalog_products(slug),
 action text NOT NULL CHECK(action IN ('withdraw','restore')),quantity integer NOT NULL CHECK(quantity>0),
 unit_slugs text[] NOT NULL,reason text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now()
);
-- statement
CREATE OR REPLACE FUNCTION ssc_adjust_inventory(p_id uuid,p_actor text,p_product text,p_action text,p_quantity integer,p_reason text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE prior ssc_inventory_adjustments; chosen text[]; expected text; changed ssc_inventory_adjustments;
BEGIN
 IF p_actor IS NULL OR length(p_actor)=0 OR p_action NOT IN ('withdraw','restore') OR p_quantity IS NULL OR p_quantity<1 OR p_quantity>100 OR p_reason IS NULL OR length(p_reason)>500 THEN RAISE EXCEPTION 'INVALID_ADJUSTMENT'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('ssc-stock-adjustment:'||p_id,0));
 SELECT * INTO prior FROM ssc_inventory_adjustments WHERE request_id=p_id;
 IF FOUND THEN
  IF prior.actor_id<>p_actor OR prior.product_slug<>p_product OR prior.action<>p_action OR prior.quantity<>p_quantity OR prior.reason<>p_reason THEN RAISE EXCEPTION 'ADJUSTMENT_REQUEST_REUSED'; END IF;
  RETURN to_jsonb(prior);
 END IF;
 -- Same sorted stock-row locks as checkout: neither a sale nor a checkout can race withdrawal.
 PERFORM 1 FROM ssc_inventory i JOIN ssc_catalog_units u ON u.slug=i.slug WHERE u.product_slug=p_product ORDER BY i.slug FOR UPDATE OF i;
 IF EXISTS(SELECT 1 FROM ssc_catalog_products WHERE slug=p_product AND archived_at IS NOT NULL) THEN RAISE EXCEPTION 'LISTING_REMOVED'; END IF;
 expected:=CASE WHEN p_action='withdraw' THEN 'available' ELSE 'withdrawn' END;
 SELECT array_agg(slug ORDER BY slug) INTO chosen FROM (
  SELECT i.slug FROM ssc_inventory i JOIN ssc_catalog_units u ON u.slug=i.slug
  WHERE u.product_slug=p_product AND i.status=expected AND i.sold_session IS NULL
   AND NOT EXISTS(SELECT 1 FROM ssc_checkouts c WHERE c.status IN ('creating','open') AND i.slug=ANY(c.slugs))
  ORDER BY i.slug LIMIT p_quantity
 ) eligible;
 IF coalesce(cardinality(chosen),0)<>p_quantity THEN RAISE EXCEPTION 'NOT_ENOUGH_ADJUSTABLE_STOCK'; END IF;
 UPDATE ssc_inventory SET status=CASE WHEN p_action='withdraw' THEN 'withdrawn' ELSE 'available' END,reservation_id=NULL WHERE slug=ANY(chosen);
 IF p_action='withdraw' THEN DELETE FROM ssc_bag_presence WHERE slug=ANY(chosen); END IF;
 INSERT INTO ssc_inventory_adjustments(request_id,actor_id,product_slug,action,quantity,unit_slugs,reason)
 VALUES(p_id,p_actor,p_product,p_action,p_quantity,chosen,p_reason) RETURNING * INTO changed;
 RETURN to_jsonb(changed);
END $$;
`;
