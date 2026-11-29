export const listingRemovalSchema=`
CREATE TABLE IF NOT EXISTS ssc_listing_removals(
 request_id uuid PRIMARY KEY,product_slug text NOT NULL REFERENCES ssc_catalog_products(slug),actor_id text NOT NULL,
 action text NOT NULL CHECK(action IN ('archive','unarchive')),quantity integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
-- statement
CREATE OR REPLACE FUNCTION ssc_remove_listing(p_id uuid,p_product text,p_actor text,p_action text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE previous ssc_listing_removals; product ssc_catalog_products; chosen text[]; changed integer:=0; receipt ssc_listing_removals;
BEGIN
 IF p_actor IS NULL OR length(p_actor)=0 OR p_action NOT IN ('archive','unarchive') THEN RAISE EXCEPTION 'INVALID_LISTING_REMOVAL'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('listing-removal:'||p_id,0));
 SELECT * INTO previous FROM ssc_listing_removals WHERE request_id=p_id;
 IF FOUND THEN
  IF previous.product_slug<>p_product OR previous.actor_id<>p_actor OR previous.action<>p_action THEN RAISE EXCEPTION 'REMOVAL_REQUEST_REUSED'; END IF;
  RETURN to_jsonb(previous);
 END IF;
 SELECT * INTO product FROM ssc_catalog_products WHERE slug=p_product FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'LISTING_NOT_FOUND'; END IF;
 PERFORM 1 FROM ssc_inventory i JOIN ssc_catalog_units u ON u.slug=i.slug WHERE u.product_slug=p_product ORDER BY i.slug FOR UPDATE OF i;
 IF p_action='archive' AND product.archived_at IS NULL THEN
  IF EXISTS(SELECT 1 FROM ssc_inventory i JOIN ssc_catalog_units u ON u.slug=i.slug WHERE u.product_slug=p_product AND (i.status='reserved' OR EXISTS(SELECT 1 FROM ssc_checkouts c WHERE c.status IN ('creating','open') AND i.slug=ANY(c.slugs)))) THEN RAISE EXCEPTION 'LISTING_IN_CHECKOUT'; END IF;
  SELECT coalesce(array_agg(i.slug ORDER BY i.slug),'{}'::text[]) INTO chosen FROM ssc_inventory i JOIN ssc_catalog_units u ON u.slug=i.slug WHERE u.product_slug=p_product AND i.status='available' AND i.sold_session IS NULL;
  UPDATE ssc_inventory SET status='withdrawn',reservation_id=NULL WHERE slug=ANY(chosen);
  GET DIAGNOSTICS changed=ROW_COUNT;
  DELETE FROM ssc_bag_presence WHERE slug IN (SELECT slug FROM ssc_catalog_units WHERE product_slug=p_product);
  UPDATE ssc_catalog_products SET archived_at=now(),archived_by=p_actor,archived_available_units=chosen WHERE slug=p_product;
 ELSIF p_action='unarchive' AND product.archived_at IS NOT NULL THEN
  UPDATE ssc_inventory SET status='available' WHERE slug=ANY(product.archived_available_units) AND status='withdrawn' AND sold_session IS NULL;
  GET DIAGNOSTICS changed=ROW_COUNT;
  UPDATE ssc_catalog_products SET archived_at=NULL,archived_by=NULL,archived_available_units='{}'::text[] WHERE slug=p_product;
 END IF;
 INSERT INTO ssc_listing_removals(request_id,product_slug,actor_id,action,quantity) VALUES(p_id,p_product,p_actor,p_action,changed) RETURNING * INTO receipt;
 RETURN to_jsonb(receipt);
END $$;
`;
