import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {inventoryDb} from '../lib/inventory-db';
import {inventorySchema} from '../db/inventory/schema';
test('multiple checkouts share stock; one paid order wins atomically, conflict retries never claim or resell cards (rolled back)',{skip:process.env.RUN_INVENTORY_DB_TEST!=='1'},async()=>{
 const db=inventoryDb(),a=randomUUID(),b=randomUUID(),c=randomUUID(),slug=`inventory-qa-${randomUUID()}`,other=`inventory-qa-${randomUUID()}`;
 try{await db.transaction([
  ...inventorySchema.split('-- statement').map(s=>db.query(s)),
  db`INSERT INTO ssc_inventory(slug) VALUES(${slug}),(${other})`,
  db`SELECT ssc_begin_checkout_v2(${a}::uuid,${a},'a',ARRAY[${slug}],'{}'::jsonb,2000000000)`,
  db`SELECT ssc_begin_checkout_v2(${b}::uuid,${b},'b',ARRAY[${slug},${other}],'{}'::jsonb,2000000000)`,
  db.query(`DO $$ BEGIN IF (SELECT status FROM ssc_inventory WHERE slug='${slug}')<>'available' THEN RAISE EXCEPTION 'CHECKOUT_HELD_STOCK'; END IF; END $$`),
  db`SELECT ssc_settle_paid_v2(${a}::uuid,'cs_winner',true)`,
  db`SELECT ssc_settle_paid_v2(${b}::uuid,'cs_loser',true)`,
  db`SELECT ssc_settle_paid_v2(${b}::uuid,'cs_loser',true)`,
  db.query(`DO $$ BEGIN
   IF (SELECT sold_session FROM ssc_inventory WHERE slug='${slug}')<>'cs_winner' THEN RAISE EXCEPTION 'WRONG_OWNER'; END IF;
   IF (SELECT status FROM ssc_inventory WHERE slug='${other}')<>'available' THEN RAISE EXCEPTION 'PARTIAL_ORDER_CLAIM'; END IF;
   IF (SELECT status FROM ssc_checkouts WHERE id='${b}')<>'conflict' THEN RAISE EXCEPTION 'CONFLICT_NOT_RECORDED'; END IF;
   IF (SELECT conflicting_slugs FROM ssc_checkout_conflicts WHERE checkout_id='${b}')<>ARRAY['${slug}'] THEN RAISE EXCEPTION 'WRONG_CONFLICT_AUDIT'; END IF;
   IF (SELECT count(*) FROM ssc_checkout_conflicts WHERE checkout_id='${b}')<>1 THEN RAISE EXCEPTION 'DUPLICATE_CONFLICT'; END IF;
  END $$`),
  db`SELECT ssc_begin_checkout_v2(${c}::uuid,${c},'c',ARRAY[${other}],'{}'::jsonb,2000000000)`,
  db`SELECT ssc_settle_paid_v2(${c}::uuid,'cs_expired',false)`,
  db.query(`DO $$ BEGIN IF (SELECT status FROM ssc_inventory WHERE slug='${other}')<>'available' THEN RAISE EXCEPTION 'EXPIRY_CHANGED_STOCK'; END IF; RAISE EXCEPTION 'EXPECTED_SAFE_ROLLBACK'; END $$`),
 ]);assert.fail('Expected rollback');}catch(error){if(!String(error).includes('EXPECTED_SAFE_ROLLBACK'))throw error;}
 assert.equal((await db`SELECT slug FROM ssc_inventory WHERE slug IN (${slug},${other})`).length,0);
});
