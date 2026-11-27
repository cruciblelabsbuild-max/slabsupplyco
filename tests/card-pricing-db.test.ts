import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {ensureCardPricing,readPricingRecords,pricingWriteQuery} from "../lib/card-pricing-store";
import {inventoryDb} from "../lib/inventory-db";
test("pricing saves, stale-edit protection, and audit history are atomic (rolled back)",{skip:process.env.RUN_PRICING_DB_TEST!=="1"},async()=>{
 await ensureCardPricing();const db=inventoryDb(),slug="launch-tangela",actor=`pricing-verification-${randomUUID()}`;
 const before=(await readPricingRecords()).find(r=>r.slug===slug)!;
 const value={slug,retailCents:before.retailCents+100,discountBps:1200,revision:before.revision};
 await assert.rejects(db.transaction([
  pricingWriteQuery(value,actor),pricingWriteQuery({...value,retailCents:value.retailCents+100},actor),
  db.query(`DO $$ BEGIN
   ASSERT (SELECT retail_cents=${value.retailCents} AND discount_bps=1200 AND revision=${before.revision+1} FROM ssc_card_prices WHERE slug='${slug}'), 'Pricing save or stale-edit protection failed';
   ASSERT (SELECT count(*)=1 FROM ssc_card_price_history WHERE actor_id='${actor}'), 'Audit history failed';
   RAISE EXCEPTION 'PRICING_ROLLBACK_VERIFIED';
  END $$`),
 ]),/PRICING_ROLLBACK_VERIFIED/);
 assert.deepEqual((await readPricingRecords()).find(r=>r.slug===slug),before);
 assert.equal(Number((await db`SELECT count(*) AS count FROM ssc_card_price_history WHERE actor_id=${actor}`)[0].count),0);
});
