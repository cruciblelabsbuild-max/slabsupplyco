import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {inventoryDb} from '../lib/inventory-db';
import {ensureCatalog,catalogAdditionQueries,catalogSnapshot} from '../lib/inventory-catalog';
import {ensureCardPricing} from '../lib/card-pricing-store';
test('inventory publication preserves saved prices and deduplicates requests and exact identities (rolled back)',{skip:process.env.RUN_INVENTORY_DB_TEST!=='1'},async()=>{
await ensureCatalog();await ensureCardPricing();
const db=inventoryDb(),before=await db`SELECT count(*)::int AS n FROM ssc_inventory`;
const {products}=await catalogSnapshot(),card=products[0],requestId=randomUUID(),actorId='rollback-catalog-verification';
const input={requestId,actorId,existingSlug:card.slug,quantity:2,retailCents:10000,discountBps:800};
const newId=randomUUID(),newSlug=`inventory-${newId}`,newCard={...card,slug:newSlug,name:'Transaction verification '+newId,quantity:2,physicalCount:1,image:`/cards/uploads/${newId}.webp`};
const newInput={requestId:newId,actorId,card:newCard,quantity:2,retailCents:20000,discountBps:1000,image:{id:newId,content:'rollback-only',sourceUrl:'https://assets.tcgdex.net/en/base/base1/58/high.webp'}};
const thirdInput={...newInput,requestId:randomUUID(),card:{...newCard,slug:'inventory-'+randomUUID()},quantity:1};
const priorPrices=await db`SELECT slug,retail_cents,discount_bps,revision FROM ssc_card_prices ORDER BY slug`;
try {
 await db.transaction([
 ...catalogAdditionQueries(input),...catalogAdditionQueries(input),
 ...catalogAdditionQueries(newInput),...catalogAdditionQueries(newInput),...catalogAdditionQueries(thirdInput),
 db.query(`DO $$ BEGIN IF (SELECT count(*) FROM ssc_catalog_units WHERE slug IN(SELECT unnest(unit_slugs) FROM ssc_catalog_additions WHERE request_id='${requestId}'::uuid))<>2 THEN RAISE EXCEPTION 'DUPLICATE STOCK'; END IF; IF (SELECT count(*) FROM ssc_catalog_units WHERE product_slug='${newSlug}')<>3 THEN RAISE EXCEPTION 'NEW PRODUCT STOCK MISMATCH'; END IF; IF (SELECT count(*) FROM ssc_catalog_products WHERE card->>'name'='${newCard.name}')<>1 THEN RAISE EXCEPTION 'DUPLICATE PRODUCT'; END IF; IF (SELECT retail_cents FROM ssc_card_prices WHERE slug='${newSlug}')<>20000 THEN RAISE EXCEPTION 'NEW PRODUCT PRICE MISMATCH'; END IF; RAISE EXCEPTION 'EXPECTED_SAFE_ROLLBACK'; END $$`)
 ]);
 throw Error('Rollback did not occur');
}catch(error){if(!String(error).includes('EXPECTED_SAFE_ROLLBACK'))throw error;}
const after=await db`SELECT count(*)::int AS n FROM ssc_inventory`,receipt=await db`SELECT request_id FROM ssc_catalog_additions WHERE request_id=${requestId}::uuid`;
const prices=await db`SELECT slug,retail_cents,discount_bps,revision FROM ssc_card_prices ORDER BY slug`;
assert.equal(before[0].n,after[0].n);assert.equal(receipt.length,0);assert.deepEqual(prices,priorPrices);
assert.equal((await db`SELECT slug FROM ssc_catalog_products WHERE slug=${newSlug}`).length,0);
assert.equal((await db`SELECT id FROM ssc_catalog_images WHERE id=${newId}::uuid`).length,0);
});
