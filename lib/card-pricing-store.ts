import {supportedMarketEstimate} from "./market-comparison";
import {catalogSnapshot} from "./inventory-catalog";
import {cache} from "react";
import {inventoryDb,ensureInventory} from "./inventory-db";
import {defaultPricingRecords,pricesFromRecords,pricingInput,type PricingRecord} from "./card-pricing";
const schema=[`CREATE TABLE IF NOT EXISTS ssc_card_prices (
 slug text PRIMARY KEY REFERENCES ssc_inventory(slug), retail_cents integer NOT NULL CHECK(retail_cents BETWEEN 100 AND 100000000 AND retail_cents%100=0),
 discount_bps integer NOT NULL CHECK(discount_bps BETWEEN 0 AND 9900), revision integer NOT NULL CHECK(revision>0),
 updated_by text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), CHECK(retail_cents::bigint*(10000-discount_bps)>=1000000)
)`,`CREATE TABLE IF NOT EXISTS ssc_card_price_history (
 id bigserial PRIMARY KEY, slug text NOT NULL REFERENCES ssc_inventory(slug), actor_id text NOT NULL,
 previous_value jsonb NOT NULL, saved_value jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
)`, `ALTER TABLE ssc_card_prices ADD COLUMN IF NOT EXISTS full_cost_cents integer CHECK(full_cost_cents BETWEEN 0 AND 100000000)`];
let initialized:Promise<void>|undefined;
export function ensureCardPricing(){return initialized||=(async()=>{await ensureInventory();const db=inventoryDb();await db.transaction(schema.map(sql=>db.query(sql)));})().catch(error=>{initialized=undefined;throw error;});}
const projection=`slug,retail_cents AS "retailCents",discount_bps AS "discountBps",revision,updated_at::text AS "updatedAt",full_cost_cents AS "fullCostCents"`;
export async function readPricingRecords(includeRemoved=false):Promise<PricingRecord[]>{
 await ensureCardPricing();const rows=await inventoryDb().query(`SELECT ${projection} FROM ssc_card_prices`) as PricingRecord[];
 const overrides=new Map(rows.map(row=>[row.slug,row]));return defaultPricingRecords((await catalogSnapshot(includeRemoved)).products).map(row=>overrides.get(row.slug)||row);
}
// Request-scoped only: new storefront requests always read the saved prices.
export const pricingSnapshot=cache(async()=>{
 const prices=pricesFromRecords(await readPricingRecords());
 for(const card of (await catalogSnapshot()).products){const price=prices[card.slug];if(price)price.estimateSupported=supportedMarketEstimate(card,price.retail);}
 return prices;
});
export async function saveCardPricing(body:Record<string,unknown>,actorId:string){
 if(!actorId)throw Error("Admin identity is required.");
 const products=(await catalogSnapshot()).products;const input=pricingInput(body,products);await ensureCardPricing();
 const rows=await pricingWriteQuery(input,actorId,defaultPricingRecords(products).find(row=>row.slug===input.slug)) as PricingRecord[];
 if(!rows.length)return null;
 return rows[0];
}
export function pricingWriteQuery(input:ReturnType<typeof pricingInput>,actorId:string,defaultRecord?:PricingRecord){
 const db=inventoryDb();
 const fallback=defaultRecord||defaultPricingRecords().find(row=>row.slug===input.slug)!;
 return db`WITH previous AS (SELECT to_jsonb(p) AS value FROM ssc_card_prices p WHERE slug=${input.slug}),
 saved AS (
  INSERT INTO ssc_card_prices(slug,retail_cents,discount_bps,revision,updated_by,full_cost_cents)
  SELECT ${input.slug},${input.retailCents},${input.discountBps},1,${actorId},${input.fullCostCents??null}
  WHERE ${input.revision}=0 OR EXISTS(SELECT 1 FROM ssc_card_prices WHERE slug=${input.slug} AND revision=${input.revision})
  ON CONFLICT(slug) DO UPDATE SET retail_cents=excluded.retail_cents,discount_bps=excluded.discount_bps,
    full_cost_cents=CASE WHEN ${input.fullCostCents!==undefined} THEN excluded.full_cost_cents ELSE ssc_card_prices.full_cost_cents END,
    revision=ssc_card_prices.revision+1,updated_by=excluded.updated_by,updated_at=now()
  WHERE ssc_card_prices.revision=${input.revision}
  RETURNING *
 ), audit AS (
  INSERT INTO ssc_card_price_history(slug,actor_id,previous_value,saved_value)
  SELECT slug,${actorId},COALESCE((SELECT value FROM previous),${JSON.stringify(fallback)}::jsonb),to_jsonb(saved) FROM saved RETURNING id
 ) SELECT slug,retail_cents AS "retailCents",discount_bps AS "discountBps",revision,updated_at::text AS "updatedAt",full_cost_cents AS "fullCostCents" FROM saved WHERE EXISTS(SELECT 1 FROM audit)`;
}
