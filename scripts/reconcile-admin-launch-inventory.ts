/** Owner-approved admin catalog -> unused launch database. Dry-run unless --apply. */
import {neon} from '@neondatabase/serverless';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {adjustmentSchema} from '../db/inventory/adjustments';

const sourceUrl=process.env.INVENTORY_DATABASE_URL||process.env.INVENTORY_POSTGRES_URL||process.env.INVENTORY_URL;
const targetUrl=process.env.INVENTORY_LIVE_DATABASE_URL;
if(!sourceUrl||!targetUrl||sourceUrl===targetUrl||new URL(sourceUrl).pathname===new URL(targetUrl).pathname)throw Error('Separate admin and staged launch databases are required.');
if(process.env.STRIPE_MODE==='live')throw Error('Reconciliation is restricted to prelaunch test mode.');
const source=neon(sourceUrl),target=neon(targetUrl);
type Product={slug:string;identity_key:string;card:Record<string,unknown>;archived_at:string|null;archived_available_units:string[]};
type Unit={slug:string;product_slug:string;status:string};
type Price={slug:string;retail_cents:number;discount_bps:number;full_cost_cents:number|null};
type Image={id:string;content:string;source_url:string};
type Snapshot={products:Product[];units:Unit[];prices:Price[];images:Image[];grails:Record<string,unknown>[];drops:Record<string,unknown>[]};
// Canonical business fields only; no customer, order, ledger or provider identifiers.
const snapshotSql=`SELECT jsonb_build_object(
 'products',coalesce((SELECT jsonb_agg(jsonb_build_object('slug',p.slug,'identity_key',p.identity_key,'card',p.card,'archived_at',to_jsonb(p)->>'archived_at','archived_available_units',coalesce(to_jsonb(p)->'archived_available_units','[]'::jsonb)) ORDER BY p.slug) FROM ssc_catalog_products p),'[]'::jsonb),
 'units',coalesce((SELECT jsonb_agg(jsonb_build_object('slug',u.slug,'product_slug',u.product_slug,'status',i.status) ORDER BY u.slug) FROM ssc_catalog_units u JOIN ssc_inventory i ON i.slug=u.slug),'[]'::jsonb),
 'prices',coalesce((SELECT jsonb_agg(jsonb_build_object('slug',p.slug,'retail_cents',p.retail_cents,'discount_bps',p.discount_bps,'full_cost_cents',p.full_cost_cents) ORDER BY p.slug) FROM ssc_card_prices p),'[]'::jsonb),
 'images',coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'content',i.content,'source_url',i.source_url) ORDER BY i.id) FROM ssc_catalog_images i),'[]'::jsonb),
 'grails',coalesce((SELECT jsonb_agg(to_jsonb(g) ORDER BY drop_month,inventory_slug) FROM ssc_grail_drop_cards g),'[]'::jsonb),
 'drops',coalesce((SELECT jsonb_agg(jsonb_build_object('month',d.month,'starts_at',d.starts_at,'ends_at',d.ends_at) ORDER BY month) FROM ssc_grail_drops d),'[]'::jsonb)
) AS snapshot`;
const read=async(db:typeof source)=>(await db.query(snapshotSql))[0].snapshot as Snapshot;
const [current,previous]=await Promise.all([read(source),read(target)]);
if(current.units.some(u=>!['available','withdrawn'].includes(u.status)))throw Error('Resolve sold/reserved source stock before launch reconciliation.');
if(previous.units.some(u=>!['available','withdrawn'].includes(u.status)))throw Error('Staged stock has operational activity.');
if(previous.products.some(p=>!current.products.some(c=>c.slug===p.slug)))throw Error('Staged-only listing requires explicit review.');
if(previous.units.some(u=>!current.units.some(c=>c.slug===u.slug&&c.product_slug===u.product_slug)))throw Error('Staged-only stock requires explicit review.');
if(previous.images.some(i=>!isDeepStrictEqual(i,current.images.find(c=>c.id===i.id))))throw Error('Existing immutable image differs; review required.');
if(current.products.some(p=>!current.prices.some(r=>r.slug===p.slug)))throw Error('Save pricing for every source listing before reconciliation.');
if(current.products.some(p=>p.archived_at&&current.units.some(u=>u.product_slug===p.slug&&u.status==='available')))throw Error('Removed source listing has available stock.');
const hash=createHash('sha256').update(JSON.stringify(current)).digest('hex');
const id=`admin-inventory-reconciliation-${hash.slice(0,16)}`;
const changed=!isDeepStrictEqual(current,previous);
if(!isDeepStrictEqual(current.drops,previous.drops)||!isDeepStrictEqual(current.grails,previous.grails))throw Error('Approved grail schedule differs; review before reconciling inventory.');
console.log(JSON.stringify({dryRun:!process.argv.includes('--apply'),changed,id,products:current.products.length,units:current.units.length,availableCopies:current.units.filter(u=>u.status==='available').length,removedListings:current.products.filter(p=>p.archived_at).length,grailListings:current.products.filter(p=>p.card.saleChannel==='grail').length,changedPrices:current.prices.filter(p=>!isDeepStrictEqual(p,previous.prices.find(q=>q.slug===p.slug))).length,customerDataCopied:false}));
// Stock-addition audit entries are legitimate prelaunch inventory, not customer activity.
const guard=`DO $$ BEGIN IF EXISTS(SELECT 1 FROM ssc_checkouts) OR EXISTS(SELECT 1 FROM ssc_wallet_entries) OR EXISTS(SELECT 1 FROM ssc_membership_activation) THEN RAISE EXCEPTION 'Live activity exists; reconciliation stopped'; END IF; END $$`;
await target.query(guard);
if(!process.argv.includes('--apply'))process.exit(0);
await mkdir('work/launch-reconciliation',{recursive:true});
await writeFile(`work/launch-reconciliation/${id}-before.json`,JSON.stringify(previous),{mode:0o600});
await writeFile(`work/launch-reconciliation/${id}-approved.json`,JSON.stringify(current),{mode:0o600});
if(!isDeepStrictEqual(current,await read(source)))throw Error('Admin catalog changed during preparation. Run again.');
await target.transaction([
 target`SELECT pg_advisory_xact_lock(hashtextextended('ssc-live-launch-migration',0))`,
 target.query('LOCK TABLE ssc_checkouts,ssc_wallet_entries,ssc_membership_activation,ssc_catalog_additions,ssc_inventory,ssc_catalog_products,ssc_catalog_units,ssc_card_prices,ssc_catalog_images,ssc_grail_drops,ssc_grail_drop_cards IN SHARE ROW EXCLUSIVE MODE'),
 target.query(guard),
 target.query(`INSERT INTO ssc_launch_migrations(id,source_hash,product_count,unit_count) SELECT $1,CASE WHEN (${snapshotSql})=$2::jsonb THEN $3 ELSE NULL END,$4,$5 ON CONFLICT(id) DO UPDATE SET source_hash=excluded.source_hash,product_count=excluded.product_count,unit_count=excluded.unit_count,applied_at=now()`,[id,JSON.stringify(previous),hash,current.products.length,current.units.length]),
 target.query(`ALTER TABLE ssc_catalog_products ADD COLUMN IF NOT EXISTS archived_at timestamptz,ADD COLUMN IF NOT EXISTS archived_by text,ADD COLUMN IF NOT EXISTS archived_available_units text[] NOT NULL DEFAULT '{}'`),
 // Apply the existing withdrawn-stock constraint upgrade before copying removed units.
 target.query(adjustmentSchema.split('-- statement')[0]),
 ...current.images.map(i=>target`INSERT INTO ssc_catalog_images(id,content,source_url) VALUES(${i.id}::uuid,${i.content},${i.source_url}) ON CONFLICT(id) DO NOTHING`),
 ...current.products.map(p=>target`INSERT INTO ssc_catalog_products(slug,identity_key,card,created_by,archived_at,archived_by,archived_available_units) VALUES(${p.slug},${p.identity_key},${JSON.stringify(p.card)}::jsonb,${id},${p.archived_at}::timestamptz,${p.archived_at?id:null},${p.archived_available_units}::text[]) ON CONFLICT(slug) DO UPDATE SET identity_key=excluded.identity_key,card=excluded.card,archived_at=excluded.archived_at,archived_by=excluded.archived_by,archived_available_units=excluded.archived_available_units`),
 ...current.units.map(u=>target`INSERT INTO ssc_inventory(slug,status) VALUES(${u.slug},${u.status}) ON CONFLICT(slug) DO UPDATE SET status=excluded.status WHERE ssc_inventory.sold_session IS NULL AND ssc_inventory.reservation_id IS NULL`),
 ...current.units.map(u=>target`INSERT INTO ssc_catalog_units(slug,product_slug) VALUES(${u.slug},${u.product_slug}) ON CONFLICT(slug) DO NOTHING`),
 ...current.prices.filter(p=>!isDeepStrictEqual(p,previous.prices.find(q=>q.slug===p.slug))).map(p=>target`WITH previous AS (SELECT to_jsonb(p) AS value FROM ssc_card_prices p WHERE slug=${p.slug}),saved AS (INSERT INTO ssc_card_prices(slug,retail_cents,discount_bps,full_cost_cents,revision,updated_by) VALUES(${p.slug},${p.retail_cents},${p.discount_bps},${p.full_cost_cents},1,${id}) ON CONFLICT(slug) DO UPDATE SET retail_cents=excluded.retail_cents,discount_bps=excluded.discount_bps,full_cost_cents=excluded.full_cost_cents,revision=ssc_card_prices.revision+1,updated_by=excluded.updated_by,updated_at=now() RETURNING *) INSERT INTO ssc_card_price_history(slug,actor_id,previous_value,saved_value) SELECT slug,${id},coalesce((SELECT value FROM previous),'{}'::jsonb),to_jsonb(saved) FROM saved`),
 // Existing approved release records must match; this operation does not change release scheduling.
]);
const after=await read(target);
if(!isDeepStrictEqual(current,after))throw Error('Launch catalog does not exactly match admin catalog; inspect the saved reconciliation snapshot.');
if(!isDeepStrictEqual(current,await read(source)))throw Error('Admin catalog changed while reconciling; run again before activation.');
console.log(JSON.stringify({verified:true,exactAdminMatch:true,sourceUnchanged:true,originalManifestPreserved:true,paymentsUnchanged:true,customerDataCopied:false}));
