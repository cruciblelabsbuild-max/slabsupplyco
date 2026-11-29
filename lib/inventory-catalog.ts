import {cache} from 'react';
import {createHash,randomUUID} from 'node:crypto';
import {ensureInventory,inventoryDb} from './inventory-db';
import {launchCards,type LaunchCard} from './launch-inventory';
import {memberSelection,type InventoryCard} from './member-selection';
import {calculateCardPrice} from './card-pricing';
export const normalizeIdentity=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[–—]/g,'-').replace(/\s+/g,' ').trim();
export function productIdentity(card:Pick<LaunchCard,'name'|'year'|'set'|'language'|'grader'|'grade'|'physicalCount'>){return createHash('sha256').update(JSON.stringify([card.name,card.year,card.set,card.language,card.grader,card.grade,String(card.physicalCount)].map(normalizeIdentity))).digest('hex');}
let ready:Promise<void>|undefined;
export function ensureCatalog(){return ready||=(async()=>{
 await ensureInventory();const db=inventoryDb();
 await db.transaction([
  db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-catalog-schema',0))`,
  db`CREATE TABLE IF NOT EXISTS ssc_catalog_products(slug text PRIMARY KEY,identity_key text NOT NULL UNIQUE,card jsonb NOT NULL,created_by text NOT NULL,created_at timestamptz NOT NULL DEFAULT now())`,
  db`ALTER TABLE ssc_catalog_products ADD COLUMN IF NOT EXISTS archived_at timestamptz,ADD COLUMN IF NOT EXISTS archived_by text,ADD COLUMN IF NOT EXISTS archived_available_units text[] NOT NULL DEFAULT '{}'`,
  db`CREATE TABLE IF NOT EXISTS ssc_catalog_units(slug text PRIMARY KEY REFERENCES ssc_inventory(slug),product_slug text NOT NULL REFERENCES ssc_catalog_products(slug))`,
  db`CREATE INDEX IF NOT EXISTS ssc_catalog_product_units ON ssc_catalog_units(product_slug)`,
  db`CREATE TABLE IF NOT EXISTS ssc_catalog_images(id uuid PRIMARY KEY,content text NOT NULL,source_url text NOT NULL,created_at timestamptz NOT NULL DEFAULT now())`,
  db`CREATE TABLE IF NOT EXISTS ssc_catalog_additions(request_id uuid PRIMARY KEY,product_slug text NOT NULL REFERENCES ssc_catalog_products(slug),actor_id text NOT NULL,unit_slugs text[] NOT NULL,created_at timestamptz NOT NULL DEFAULT now())`,
  db`CREATE TABLE IF NOT EXISTS ssc_inventory_imports(id uuid PRIMARY KEY,actor_id text NOT NULL,filename text NOT NULL,file_hash text NOT NULL,created_at timestamptz NOT NULL DEFAULT now())`,
  db`CREATE TABLE IF NOT EXISTS ssc_inventory_import_rows(id uuid PRIMARY KEY,batch_id uuid NOT NULL REFERENCES ssc_inventory_imports(id),position integer NOT NULL,raw jsonb NOT NULL,proposal jsonb,status text NOT NULL DEFAULT 'pending',message text NOT NULL DEFAULT '',published_slug text,updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(batch_id,position))`,
  ...launchCards.map(card=>db`INSERT INTO ssc_catalog_products(slug,identity_key,card,created_by) VALUES(${card.slug},${productIdentity(card)},${JSON.stringify(card)}::jsonb,'launch-catalog') ON CONFLICT DO NOTHING`),
  ...memberSelection.map(card=>db`INSERT INTO ssc_catalog_units(slug,product_slug) VALUES(${card.slug},${card.productSlug}) ON CONFLICT DO NOTHING`),
  db`CREATE TABLE IF NOT EXISTS ssc_catalog_copy_revisions(id text PRIMARY KEY,applied_at timestamptz NOT NULL DEFAULT now())`,
  // Copy-only migration: preserve product identities, stock, saved pricing and history.
  db`WITH revision AS (
    INSERT INTO ssc_catalog_copy_revisions(id) VALUES('collector-copy-2026-11-27-v2') ON CONFLICT DO NOTHING RETURNING id
   ), patches AS (
    SELECT * FROM jsonb_to_recordset(${JSON.stringify(launchCards.map(c=>({slug:c.slug,description:c.description,collectorNote:c.collectorNote})))}::jsonb) AS x(slug text,description text,"collectorNote" text)
   ) UPDATE ssc_catalog_products p SET card=p.card||jsonb_build_object('description',x.description,'collectorNote',x."collectorNote") FROM patches x WHERE p.slug=x.slug AND EXISTS(SELECT 1 FROM revision)`,
 ]);
})().catch(e=>{ready=undefined;throw e;});}
export const catalogSnapshot=cache(async(includeRemoved=false)=>{
 await ensureCatalog();const rows=await inventoryDb()`SELECT p.card,p.archived_at,u.slug AS unit_slug,p.slug AS product_slug FROM ssc_catalog_products p JOIN ssc_catalog_units u ON u.product_slug=p.slug WHERE ${includeRemoved} OR p.archived_at IS NULL ORDER BY p.created_at,p.slug,u.slug`;
 const products=new Map<string,LaunchCard>(),units:InventoryCard[]=[],removedSlugs=new Set<string>();
 for(const row of rows){if(row.archived_at)removedSlugs.add(row.product_slug);const card=row.card as LaunchCard;const previous=products.get(row.product_slug);products.set(row.product_slug,{...card,quantity:(previous?.quantity||0)+1});units.push({...card,slug:row.unit_slug,productSlug:row.product_slug});}
 return {products:[...products.values()],units,removedSlugs:[...removedSlugs]};
});
export type CatalogAddition={requestId:string;actorId:string;existingSlug?:string;card?:LaunchCard;quantity:number;retailCents:number;discountBps:number;fullCostCents?:number|null;image?:{id:string;content:string;sourceUrl:string}};
export function catalogAdditionQueries(input:CatalogAddition){
 if(!/^[a-f0-9-]{36}$/.test(input.requestId)||!input.actorId||!Number.isSafeInteger(input.quantity)||input.quantity<1||input.quantity>100)throw Error('Invalid inventory addition.');
 calculateCardPrice(input.retailCents,input.discountBps);if(input.fullCostCents!=null&&(!Number.isSafeInteger(input.fullCostCents)||input.fullCostCents<0||input.fullCostCents>100000000))throw Error("Invalid full cost.");const db=inventoryDb();
 const identity=input.card?productIdentity(input.card):null,slug=input.existingSlug||input.card?.slug;if(!slug)throw Error('Choose a verified card.');
 const unitIds=Array.from({length:input.quantity},(_,i)=>!input.existingSlug&&i===0?slug:`inventory-${randomUUID()}`);
 // One database transaction and advisory lock bind the request receipt, canonical
 // product, stock units, initial pricing, immutable photo and import audit.
 const statements=[db`SELECT pg_advisory_xact_lock(hashtextextended(${'catalog-add:'+input.requestId},0))`];
 if(identity)statements.push(db`SELECT pg_advisory_xact_lock(hashtextextended(${'catalog-product:'+identity},0))`);
 if(input.image)statements.push(db`INSERT INTO ssc_catalog_images(id,content,source_url) VALUES(${input.image.id}::uuid,${input.image.content},${input.image.sourceUrl}) ON CONFLICT DO NOTHING`);
 if(input.card)statements.push(db`INSERT INTO ssc_catalog_products(slug,identity_key,card,created_by) VALUES(${input.card.slug},${identity},${JSON.stringify(input.card)}::jsonb,${input.actorId}) ON CONFLICT(identity_key) DO NOTHING`);
 statements.push(db`INSERT INTO ssc_catalog_additions(request_id,product_slug,actor_id,unit_slugs) SELECT ${input.requestId}::uuid,p.slug,${input.actorId},${unitIds}::text[] FROM ssc_catalog_products p WHERE p.archived_at IS NULL AND ((${identity!==null} AND p.identity_key=${identity}) OR (${identity===null} AND p.slug=${slug})) ON CONFLICT DO NOTHING`);
 statements.push(db`INSERT INTO ssc_inventory(slug) SELECT unnest(unit_slugs) FROM ssc_catalog_additions WHERE request_id=${input.requestId}::uuid AND actor_id=${input.actorId} ON CONFLICT DO NOTHING`);
 statements.push(db`INSERT INTO ssc_catalog_units(slug,product_slug) SELECT unnest(unit_slugs),product_slug FROM ssc_catalog_additions WHERE request_id=${input.requestId}::uuid AND actor_id=${input.actorId} ON CONFLICT DO NOTHING`);
 statements.push(db`INSERT INTO ssc_card_prices(slug,retail_cents,discount_bps,revision,updated_by,full_cost_cents) SELECT product_slug,${input.retailCents},${input.discountBps},1,${input.actorId},${input.fullCostCents??null} FROM ssc_catalog_additions WHERE request_id=${input.requestId}::uuid AND actor_id=${input.actorId} ON CONFLICT DO NOTHING`);
 statements.push(db`SELECT product_slug,cardinality(unit_slugs)::int AS quantity,actor_id FROM ssc_catalog_additions WHERE request_id=${input.requestId}::uuid`);
 return statements;
}
export async function addCatalogStock(input:CatalogAddition){
 await ensureCatalog();await (await import('./card-pricing-store')).ensureCardPricing();
 const result=await inventoryDb().transaction(catalogAdditionQueries(input)),receipt=result.at(-1)?.[0];if(!receipt||receipt.actor_id!==input.actorId)throw Error('This listing may have been removed. Restore it in Inventory before adding copies.');return {slug:String(receipt.product_slug),quantity:Number(receipt.quantity)};
}
