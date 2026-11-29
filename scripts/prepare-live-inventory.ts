/** Run with private source + live env files; dry-run by default. Never copies customer data. */
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {neon} from '@neondatabase/serverless';
import type {LaunchCard} from '../lib/launch-inventory';
import type {InventoryCard} from '../lib/member-selection';
import type {PricingRecord} from '../lib/card-pricing';
const sourceUrl=process.env.INVENTORY_DATABASE_URL||process.env.INVENTORY_POSTGRES_URL||process.env.INVENTORY_URL,targetUrl=process.env.INVENTORY_LIVE_DATABASE_URL;
if(!sourceUrl||!targetUrl||sourceUrl===targetUrl||new URL(sourceUrl).pathname===new URL(targetUrl).pathname)throw Error('Separate source and live databases are required.');
const snapshot=JSON.parse(await readFile('work/live-launch-source.json','utf8')) as {catalog:{products:LaunchCard[];units:InventoryCard[]};prices:PricingRecord[];stock:{slug:string;status:string}[];images:{id:string;content:string;source_url:string}[]};
const {catalog,prices,stock,images}=snapshot;
if(catalog.products.length!==24||catalog.units.length!==28||catalog.units.some(u=>stock.find(s=>s.slug===u.slug)?.status!=='available'))throw Error('Launch inventory changed; review stock before proceeding.');
process.env.STRIPE_MODE='live';
const {launchCards}=await import('../lib/launch-inventory'),{productIdentity,ensureCatalog}=await import('../lib/inventory-catalog'),{grailFeatures}=await import('../lib/grail-selection'),{monthlyGrailRelease}=await import('../lib/grail-release');
if(launchCards.some(c=>!catalog.products.some(p=>p.slug===c.slug)))throw Error('Unexpected seed product.');
const feature=grailFeatures('2026-12').find(c=>c.slug==='topsun-charizard-blue-back');if(!feature)throw Error('Approved featured grail is missing.');
const grail:LaunchCard={...feature,slug:'inventory-grail-topsun-charizard-blue-back-psa7',grader:'PSA',gradeNumber:7,language:'Japanese',quantity:1,physicalCount:1,collectorNote:feature.description.split('\n\n')[0],saleChannel:'grail'};
const products=[...catalog.products,grail],units=[...catalog.units,{...grail,productSlug:grail.slug}];
if(new Set(units.map(u=>u.slug)).size!==units.length||products.some(p=>!prices.some(r=>r.slug===p.slug)&&p!==grail))throw Error('Launch catalog or pricing is incomplete.');
const hash=createHash('sha256').update(JSON.stringify({products,units,prices,images})).digest('hex'),db=neon(targetUrl),id='launch-inventory-2026-v1';
const manifestExists=(await db`SELECT to_regclass('public.ssc_launch_migrations') AS name`)[0].name;
if(manifestExists){const previous=(await db`SELECT source_hash FROM ssc_launch_migrations WHERE id=${id}`)[0];if(previous){if(previous.source_hash!==hash)throw Error('Launch migration already exists with different stock.');console.log(JSON.stringify({alreadyPrepared:true,products:products.length,units:units.length,customerDataCopied:false}));process.exit(0);}}
const tables=await db`SELECT tablename FROM pg_tables WHERE schemaname='public'`;
const allowed=new Set(['ssc_inventory','ssc_catalog_products','ssc_catalog_units','ssc_catalog_copy_revisions','ssc_catalog_images','ssc_card_prices','ssc_email_config','ssc_membership_activation_config','ssc_grail_candidates','ssc_launch_migrations']);
for(const {tablename} of tables){if(!/^ssc_[a-z_]+$/.test(tablename))throw Error('Unexpected live database table.');if(!allowed.has(tablename)&&Number((await db.query(`SELECT count(*)::int AS n FROM "${tablename}"`))[0].n))throw Error('Live database has operational data; migration stopped.');}
console.log(JSON.stringify({dryRun:!process.argv.includes('--apply'),products:products.length,memberDealUnits:catalog.units.length,grailUnits:1,grailStartsAt:monthlyGrailRelease('2026-12'),customerDataCopied:false}));
if(!process.argv.includes('--apply'))process.exit(0);
await ensureCatalog();await (await import('../lib/card-pricing-store')).ensureCardPricing();await (await import('../lib/affiliates')).ensureAffiliates();await (await import('../lib/membership-activation')).ensureActivation();await (await import('../lib/tickets/store')).ensureTickets();await (await import('../lib/grail-discovery')).ensureGrailReveals();await (await import('../lib/email/marketing')).ensureMemberMarketing();
await db.transaction([
 db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-live-launch-migration',0))`,
 db`CREATE TABLE IF NOT EXISTS ssc_launch_migrations(id text PRIMARY KEY,source_hash text NOT NULL,product_count integer NOT NULL,unit_count integer NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())`,
 db`INSERT INTO ssc_launch_migrations(id,source_hash,product_count,unit_count) VALUES(${id},${hash},${products.length},${units.length}) ON CONFLICT(id) DO UPDATE SET source_hash=CASE WHEN ssc_launch_migrations.source_hash=excluded.source_hash THEN ssc_launch_migrations.source_hash ELSE NULL END`,
 db`DO $$ BEGIN IF EXISTS(SELECT 1 FROM ssc_checkouts) OR EXISTS(SELECT 1 FROM ssc_wallet_entries) OR EXISTS(SELECT 1 FROM ssc_membership_activation) OR EXISTS(SELECT 1 FROM ssc_catalog_additions) THEN RAISE EXCEPTION 'Live activity exists; migration stopped'; END IF; END $$`,
 ...images.map(i=>db`INSERT INTO ssc_catalog_images(id,content,source_url) VALUES(${i.id}::uuid,${i.content},${i.source_url}) ON CONFLICT(id) DO NOTHING`),
 ...products.map(card=>db`INSERT INTO ssc_catalog_products(slug,identity_key,card,created_by) VALUES(${card.slug},${productIdentity(card)},${JSON.stringify(card)}::jsonb,'approved-launch-migration') ON CONFLICT(slug) DO UPDATE SET card=excluded.card WHERE ssc_catalog_products.created_by IN ('launch-catalog','approved-launch-migration')`),
 ...units.map(u=>db`INSERT INTO ssc_inventory(slug) VALUES(${u.slug}) ON CONFLICT DO NOTHING`),
 ...units.map(u=>db`INSERT INTO ssc_catalog_units(slug,product_slug) VALUES(${u.slug},${u.productSlug}) ON CONFLICT DO NOTHING`),
 ...[...prices,{slug:grail.slug,retailCents:150000,discountBps:800}].map(p=>db`INSERT INTO ssc_card_prices(slug,retail_cents,discount_bps,revision,updated_by) VALUES(${p.slug},${p.retailCents},${p.discountBps},1,'approved-launch-migration') ON CONFLICT DO NOTHING`),
 db`INSERT INTO ssc_grail_drops(month,starts_at) VALUES('2026-12',${monthlyGrailRelease('2026-12')}::timestamptz) ON CONFLICT DO NOTHING`,
 db`INSERT INTO ssc_grail_drop_cards(drop_month,inventory_slug,source_verified) VALUES('2026-12',${grail.slug},true) ON CONFLICT DO NOTHING`,
]);
const counts=(await db`SELECT (SELECT count(*)::int FROM ssc_catalog_products) AS products,(SELECT count(*)::int FROM ssc_inventory WHERE status='available') AS available,(SELECT count(*)::int FROM ssc_checkouts) AS checkouts,(SELECT count(*)::int FROM ssc_wallet_entries) AS credits,(SELECT count(*)::int FROM ssc_membership_activation) AS memberships`)[0];
if(counts.products!==products.length||counts.available!==units.length||counts.checkouts||counts.credits||counts.memberships)throw Error('Live launch verification failed.');
console.log(JSON.stringify({prepared:true,...counts,customerDataCopied:false}));
