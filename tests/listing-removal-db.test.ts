import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {ensureListingRemoval,listingRemovalQuery,listingRemovalInput} from '../lib/inventory-listing-removal';
import {inventoryDb} from '../lib/inventory-db';
import {catalogSnapshot,productIdentity} from '../lib/inventory-catalog';
import {ensureCardPricing} from '../lib/card-pricing-store';
import {ensureGrails,grailPreviewCards,confirmedGrailDrop} from '../lib/grail-data';
import {grailFeatures} from '../lib/grail-selection';
import {discoveryDrop} from '../lib/grail-discovery';
const enabled=process.env.RUN_INVENTORY_DB_TEST==='1';
test('listing actions validate known identifiers and require an explicit remove or restore action',()=>{
 const input={requestId:randomUUID(),productSlug:'launch-psyduck',action:'archive'};
 assert.equal(listingRemovalInput.safeParse(input).success,true);
 for(const patch of [{action:'delete-everything'},{requestId:'wrong'},{productSlug:'../private'}])assert.equal(listingRemovalInput.safeParse({...input,...patch}).success,false);
});
test('removal and restoration are atomic, idempotent, block checkout, and preserve sold and previously withdrawn stock (rolled back)',{skip:!enabled},async()=>{
 await ensureListingRemoval();await ensureCardPricing();const db=inventoryDb(),base=(await catalogSnapshot()).products[0],slug='inventory-'+randomUUID(),actor='qa-listing-removal',id=randomUUID(),restore=randomUUID(),units=[slug,slug+'-sold',slug+'-withdrawn'];
 const card={...base,slug,name:'Removal verification '+slug};const input={requestId:id,productSlug:slug,action:'archive' as const};
 await assert.rejects(db.transaction([
  db`INSERT INTO ssc_catalog_products(slug,identity_key,card,created_by) VALUES(${slug},${productIdentity(card)},${JSON.stringify(card)}::jsonb,${actor})`,
  ...units.map(unit=>db`INSERT INTO ssc_inventory(slug) VALUES(${unit})`),...units.map(unit=>db`INSERT INTO ssc_catalog_units(slug,product_slug) VALUES(${unit},${slug})`),
  db`UPDATE ssc_inventory SET status='sold',sold_session='historical-paid-order' WHERE slug=${units[1]}`,
  db`UPDATE ssc_inventory SET status='withdrawn' WHERE slug=${units[2]}`,
  db`INSERT INTO ssc_card_prices(slug,retail_cents,discount_bps,revision,updated_by,full_cost_cents) VALUES(${slug},25000,500,1,${actor},14000)`,
  listingRemovalQuery(input,actor),listingRemovalQuery(input,actor),
  db.query(`DO $$ BEGIN
   ASSERT (SELECT archived_at IS NOT NULL FROM ssc_catalog_products WHERE slug='${slug}'), 'Listing still visible';
   ASSERT (SELECT status='withdrawn' FROM ssc_inventory WHERE slug='${slug}'), 'Removed copy still payable';
   ASSERT (SELECT count(*)=1 FROM ssc_listing_removals WHERE request_id='${id}'), 'Removal duplicated';
   BEGIN PERFORM ssc_begin_checkout_v2('${randomUUID()}','removed-checkout','hash',ARRAY['${slug}'],'{}',2000000000);RAISE EXCEPTION 'REMOVED_CARD_PAYABLE';EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%CARD_UNAVAILABLE%' THEN RAISE; END IF; END;
   BEGIN PERFORM ssc_adjust_inventory('${randomUUID()}','${actor}','${slug}','restore',1,'');RAISE EXCEPTION 'ARCHIVED_STOCK_RESTORED';EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%LISTING_REMOVED%' THEN RAISE; END IF; END;
   BEGIN PERFORM ssc_remove_listing('${id}','${slug}','other-admin','archive');RAISE EXCEPTION 'REUSED_REMOVAL';EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%REMOVAL_REQUEST_REUSED%' THEN RAISE; END IF; END;
  END $$`),
  listingRemovalQuery({...input,requestId:restore,action:'unarchive'},actor),
  db.query(`DO $$ BEGIN
   ASSERT (SELECT archived_at IS NULL FROM ssc_catalog_products WHERE slug='${slug}'), 'Listing not restored';
   ASSERT (SELECT status='available' FROM ssc_inventory WHERE slug='${slug}'), 'Available copy not restored';
   ASSERT (SELECT status='sold' AND sold_session='historical-paid-order' FROM ssc_inventory WHERE slug='${units[1]}'), 'Sold history changed';
   ASSERT (SELECT status='withdrawn' FROM ssc_inventory WHERE slug='${units[2]}'), 'Previously withdrawn stock restored';
   ASSERT (SELECT retail_cents=25000 AND full_cost_cents=14000 FROM ssc_card_prices WHERE slug='${slug}'), 'Financial records changed';
   RAISE EXCEPTION 'LISTING_ROLLBACK_VERIFIED'; END $$`),
 ]),/LISTING_ROLLBACK_VERIFIED/);
 assert.equal((await db`SELECT slug FROM ssc_catalog_products WHERE slug=${slug}`).length,0);
});
test('an active first-paid-wins checkout prevents listing removal (rolled back)',{skip:!enabled},async()=>{
 await ensureListingRemoval();const db=inventoryDb(),base=(await catalogSnapshot()).products[0],slug='inventory-'+randomUUID(),id=randomUUID(),card={...base,slug,name:'Checkout protection '+slug};
 await assert.rejects(db.transaction([
  db`INSERT INTO ssc_catalog_products(slug,identity_key,card,created_by) VALUES(${slug},${productIdentity(card)},${JSON.stringify(card)}::jsonb,'qa')`,
  db`INSERT INTO ssc_inventory(slug) VALUES(${slug})`,db`INSERT INTO ssc_catalog_units(slug,product_slug) VALUES(${slug},${slug})`,
  db`INSERT INTO ssc_checkouts(id,user_id,cart_hash,slugs,payload,status,expires_at) VALUES(${randomUUID()}::uuid,'qa-open-listing','hash',${[slug]}::text[],'{}','open',2000000000)`,
  listingRemovalQuery({requestId:id,productSlug:slug,action:'archive'},'qa'),
 ]),/LISTING_IN_CHECKOUT/);
});
test('removed grails stay out of inventory and editorial fallback; restoration retains one grail copy', {skip:!enabled},async()=>{
 await ensureListingRemoval();await ensureGrails();const db=inventoryDb(),feature=grailFeatures('2026-12')[0],slug='inventory-qa-grail-'+randomUUID(),card={...feature,slug,saleChannel:'grail',grader:'PSA',gradeNumber:7,language:'Japanese',physicalCount:1,quantity:1,collectorNote:'QA'},actor='qa-grail-removal';
 try{
  await db.transaction([
   db`INSERT INTO ssc_catalog_products(slug,identity_key,card,created_by) VALUES(${slug},${productIdentity(card)},${JSON.stringify(card)}::jsonb,${actor})`,
   db`INSERT INTO ssc_inventory(slug) VALUES(${slug})`,db`INSERT INTO ssc_catalog_units(slug,product_slug) VALUES(${slug},${slug})`,
  ]);
  assert.ok((await catalogSnapshot()).units.some(c=>c.slug===slug&&c.saleChannel==='grail'));
  await listingRemovalQuery({requestId:randomUUID(),productSlug:slug,action:'archive'},actor);
  assert.equal((await catalogSnapshot()).products.some(c=>c.slug===slug),false);
  assert.equal((await catalogSnapshot()).units.some(c=>c.slug===slug),false);
  assert.ok((await catalogSnapshot(true)).removedSlugs.includes(slug));
  assert.equal((await grailPreviewCards('2026-12')).some(c=>c.name===feature.name),false);
  assert.equal(await confirmedGrailDrop('2026-12'),null);
  assert.equal(await discoveryDrop(new Date('2026-11-29T18:00:00Z')),null);
  await listingRemovalQuery({requestId:randomUUID(),productSlug:slug,action:'unarchive'},actor);
  assert.equal((await catalogSnapshot()).units.filter(c=>c.slug===slug).length,1);
 }finally{
  await db.transaction([db`DELETE FROM ssc_listing_removals WHERE product_slug=${slug}`,db`DELETE FROM ssc_catalog_units WHERE product_slug=${slug}`,db`DELETE FROM ssc_inventory WHERE slug=${slug}`,db`DELETE FROM ssc_catalog_products WHERE slug=${slug}`]);
 }
});
