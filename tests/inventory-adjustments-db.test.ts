import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {ensureInventoryAdjustments,adjustmentQuery} from '../lib/inventory-adjustments';import {inventoryDb} from '../lib/inventory-db';import {catalogSnapshot,productIdentity} from '../lib/inventory-catalog';
test('withdrawal and restoration are audited, idempotent, excluded from checkout and never touch sold or pending copies (rolled back)',{skip:process.env.RUN_INVENTORY_DB_TEST!=='1'},async()=>{
 await ensureInventoryAdjustments();const db=inventoryDb(),product='inventory-'+randomUUID(),base=(await catalogSnapshot()).products[0],card={...base,slug:product,name:'Rollback stock check '+product},units=[product,product+'-copy-2',product+'-copy-3'],checkout=randomUUID(),withdraw=randomUUID(),restore=randomUUID();
 const request={requestId:withdraw,productSlug:product,action:'withdraw' as const,quantity:1,reason:'Inventory adjustment verification'},actor='rollback-stock-check';
 await assert.rejects(db.transaction([
  db`INSERT INTO ssc_catalog_products(slug,identity_key,card,created_by) VALUES(${product},${productIdentity(card)},${JSON.stringify(card)}::jsonb,${actor})`,
  ...units.map(slug=>db`INSERT INTO ssc_inventory(slug) VALUES(${slug})`),...units.map(slug=>db`INSERT INTO ssc_catalog_units(slug,product_slug) VALUES(${slug},${product})`),
  db`INSERT INTO ssc_checkouts(id,user_id,cart_hash,slugs,payload,status,expires_at) VALUES(${checkout}::uuid,${actor},'pending',${[units[1]]}::text[],'{}'::jsonb,'open',2000000000)`,
  db`UPDATE ssc_inventory SET status='sold',sold_session='already-paid' WHERE slug=${units[2]}`,
  adjustmentQuery(request,actor),adjustmentQuery(request,actor),
  db.query(`DO $$ BEGIN IF (SELECT status FROM ssc_inventory WHERE slug='${product}')<>'withdrawn' OR (SELECT count(*) FROM ssc_inventory_adjustments WHERE request_id='${withdraw}')<>1 THEN RAISE EXCEPTION 'WITHDRAWAL_NOT_IDEMPOTENT'; END IF;
   BEGIN PERFORM ssc_begin_checkout_v2('${randomUUID()}'::uuid,'blocked-stock-check','blocked',ARRAY['${product}'],'{}'::jsonb,2000000000);RAISE EXCEPTION 'WITHDRAWN_CARD_PAYABLE';EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%CARD_UNAVAILABLE%' THEN RAISE; END IF; END;
   BEGIN PERFORM ssc_adjust_inventory('${randomUUID()}'::uuid,'${actor}','${product}','withdraw',1,'');RAISE EXCEPTION 'PROTECTED_STOCK_CHANGED';EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%NOT_ENOUGH_ADJUSTABLE_STOCK%' THEN RAISE; END IF; END;
   BEGIN PERFORM ssc_adjust_inventory('${withdraw}'::uuid,'${actor}','${product}','withdraw',2,'');RAISE EXCEPTION 'REUSED_ID_ACCEPTED';EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%ADJUSTMENT_REQUEST_REUSED%' THEN RAISE; END IF; END;END $$`),
  adjustmentQuery({...request,requestId:restore,action:'restore'},actor),
  db.query(`DO $$ BEGIN IF (SELECT status FROM ssc_inventory WHERE slug='${product}')<>'available' OR (SELECT status FROM ssc_inventory WHERE slug='${units[1]}')<>'available' OR (SELECT sold_session FROM ssc_inventory WHERE slug='${units[2]}')<>'already-paid' OR (SELECT count(*) FROM ssc_inventory_adjustments WHERE product_slug='${product}')<>2 THEN RAISE EXCEPTION 'RESTORATION_FAILED';END IF;RAISE EXCEPTION 'EXPECTED_SAFE_ROLLBACK';END $$`),
 ]),/EXPECTED_SAFE_ROLLBACK/);
 assert.equal((await db`SELECT slug FROM ssc_catalog_products WHERE slug=${product}`).length,0);
});
