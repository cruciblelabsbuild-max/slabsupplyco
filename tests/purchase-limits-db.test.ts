import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {inventorySchema} from '../db/inventory/schema';
import {creditSchema} from '../db/credit/schema';
import {purchaseLimitsSchema} from '../db/inventory/purchase-limits';
async function fixture(){
 const db=new PGlite();await db.exec(inventorySchema);
 await db.exec(`CREATE TABLE ssc_trade_credit(user_id text,amount_cents integer,status text,currency text);
 CREATE TABLE ssc_catalog_products(slug text PRIMARY KEY,card jsonb NOT NULL);
 CREATE TABLE ssc_catalog_units(slug text PRIMARY KEY,product_slug text);
 CREATE TABLE ssc_grail_drops(month text PRIMARY KEY,starts_at timestamptz,ends_at timestamptz);
 CREATE TABLE ssc_grail_drop_cards(drop_month text,inventory_slug text);`);
 await db.exec(creditSchema);await db.exec(purchaseLimitsSchema);
 for(let i=0;i<12;i++)await product(db,'p'+i);
 return db;
}
async function product(db:PGlite,id:string,channel='member',month?:string,physicalCount=1){
 await db.query('INSERT INTO ssc_catalog_products VALUES($1,$2)',[id,JSON.stringify({saleChannel:channel,physicalCount})]);
 for(const suffix of ['','-copy']){const slug=id+suffix;await db.query('INSERT INTO ssc_inventory(slug) VALUES($1)',[slug]);await db.query('INSERT INTO ssc_catalog_units VALUES($1,$2)',[slug,id]);
 if(month){await db.query("INSERT INTO ssc_grail_drops VALUES($1,now()-interval '1 day',NULL) ON CONFLICT DO NOTHING",[month]);await db.query('INSERT INTO ssc_grail_drop_cards VALUES($1,$2)',[month,slug]);}}
}
async function begin(db:PGlite,user:string,slugs:string[],id:string=randomUUID(),hash:string=id,credit=0){
 const payload={metadata:{credit_cents:String(credit),card_cents:String(Math.max(100,credit)),membership_cents:'0'}};
 const result=await db.query<{checkout:{id:string}}>('SELECT ssc_begin_credit_checkout($1,$2,$3,$4,$5,2000000000,$6) AS checkout',[id,user,hash,slugs,JSON.stringify(payload),credit]);return result.rows[0].checkout.id;
}
async function paid(db:PGlite,id:string){return db.query("SELECT ssc_settle_credit_paid($1,$2,true)",[id,'cs_'+id]);}
const cases:Record<string,(db:PGlite)=>Promise<void>>={
 'one listing cannot be duplicated in a bag or purchased through another copy within 30 days':async db=>{
 await assert.rejects(begin(db,'a',['p0','p0-copy']),/PURCHASE_LIMIT_REPEAT/);
 const id=await begin(db,'a',['p0']);await paid(db,id);await paid(db,id);
 await assert.rejects(begin(db,'a',['p0-copy']),/PURCHASE_LIMIT_REPEAT/);
 await begin(db,'b',['p0-copy']);
 assert.equal((await db.query<{count:number}>('SELECT count(*)::int AS count FROM ssc_inventory WHERE status=\'sold\'')).rows[0].count,1);
 },
 'rolling window uses paid time, permits purchases after 30 days, and ignores canceled/refunded orders':async db=>{
 const id=await begin(db,'a',['p0']);await db.query("UPDATE ssc_checkouts SET created_at=now()-interval '90 days' WHERE id=$1",[id]);await paid(db,id);
 await assert.rejects(begin(db,'a',['p0-copy']),/PURCHASE_LIMIT_REPEAT/);
 await db.query("UPDATE ssc_checkouts SET paid_at=now()-interval '30 days' WHERE id=$1",[id]);const next=await begin(db,'a',['p0-copy']);
 await db.query("SELECT ssc_settle_credit_paid($1,$2,false)",[next,'cs_'+next]);
 await db.query("UPDATE ssc_checkouts SET paid_at=now(),status='refunded' WHERE id=$1",[id]);
 await begin(db,'a',['p0-copy']);
 },
 'five deal cards across orders, exact boundary, and an independent monthly grail allowance':async db=>{
 let id=await begin(db,'a',['p0','p1','p2','p3']);await paid(db,id);
 id=await begin(db,'a',['p4']);await paid(db,id);
 await assert.rejects(begin(db,'a',['p5']),/PURCHASE_LIMIT_DEALS:5/);
 await product(db,'g0','grail','2026-12');id=await begin(db,'a',['g0']);await paid(db,id);
 await product(db,'g1','grail','2026-12');await assert.rejects(begin(db,'a',['g1']),/PURCHASE_LIMIT_GRAIL/);
 await product(db,'g2','grail','2027-01');await begin(db,'a',['g2']);
 },
 'multiple grails in one drop cannot be bought together; drop identity survives a rolling-window boundary':async db=>{
 await product(db,'g0','grail','2026-12');await product(db,'g1','grail','2026-12');
 await assert.rejects(begin(db,'a',['g0','g1']),/PURCHASE_LIMIT_GRAIL/);
 const id=await begin(db,'a',['g0']);await paid(db,id);await db.query("UPDATE ssc_checkouts SET paid_at=now()-interval '31 days' WHERE id=$1",[id]);
 await assert.rejects(begin(db,'a',['g1']),/PURCHASE_LIMIT_GRAIL/);
 await product(db,'unreleased','grail');await assert.rejects(begin(db,'b',['unreleased']),/PURCHASE_LIMIT_GRAIL_UNAVAILABLE/);
 },
 'sets count physical cards; mixed carts cannot exceed the deal allowance':async db=>{
 await product(db,'trio','member',undefined,3);await assert.rejects(begin(db,'a',['trio','p0','p1','p2']),/PURCHASE_LIMIT_DEALS:5/);
 const id=await begin(db,'a',['trio','p0','p1']);await paid(db,id);await assert.rejects(begin(db,'a',['p2']),/PURCHASE_LIMIT_DEALS:5/);
 },
 'pending checkout retries are idempotent, concurrent requests cannot open a second allowance, cancel releases it':async db=>{
 const id=await begin(db,'a',['p0','p1','p2','p3','p4'],undefined,'same');assert.equal(await begin(db,'a',['p0','p1','p2','p3','p4'],undefined,'same'),id);
 const attempts=await Promise.allSettled([begin(db,'a',['p5']),begin(db,'a',['p6'])]);assert.ok(attempts.every(x=>x.status==='rejected'));
 await db.query("SELECT ssc_settle_credit_paid($1,$2,false)",[id,'cs_'+id]);await begin(db,'a',['p5']);
 },
 'fully credit-funded orders use the same limits, post credit once, and count as paid purchases':async db=>{
 await db.exec("INSERT INTO ssc_wallet_entries VALUES('fund','a',1000,'test','test',now())");
 const id=randomUUID(),payload=JSON.stringify({metadata:{membership_cents:'0',card_cents:'100',credit_cents:'100'}});
 await db.query('SELECT ssc_pay_credit_order($1,$2,$3,$4,$5,100,$6)',[id,'a','credit',['p0'],payload,'{}']);
 await assert.rejects(begin(db,'a',['p0-copy']),/PURCHASE_LIMIT_REPEAT/);
 assert.equal((await db.query<{amount_cents:number}>("SELECT amount_cents FROM ssc_wallet_entries WHERE id=$1",['spend:'+id])).rows[0].amount_cents,-100);
 assert.ok((await db.query<{paid_at:Date}>('SELECT paid_at FROM ssc_checkouts WHERE id=$1',[id])).rows[0].paid_at);
 },
 'admin cap changes apply to new checkouts; approved open checkouts settle and snapshots remain immutable':async db=>{
 const id=await begin(db,'a',['p0','p1']);await db.exec('UPDATE ssc_purchase_limit_settings SET deal_cards=1');await paid(db,id);
 await assert.rejects(begin(db,'a',['p2']),/PURCHASE_LIMIT_DEALS:1/);
 await db.exec("UPDATE ssc_catalog_products SET card='{\"physicalCount\":50}' WHERE slug='p0'");
 assert.equal((await db.query<{physical_count:number}>("SELECT physical_count FROM ssc_purchase_limit_items WHERE checkout_id=$1 AND slug='p0'",[id])).rows[0].physical_count,1);
 await assert.rejects(db.exec('UPDATE ssc_purchase_limit_settings SET deal_cards=0'));
 },
 'schema upgrades are repeatable and backfill existing paid orders without erasing records':async db=>{
 const id=await begin(db,'a',['p0']);await paid(db,id);await db.exec('DELETE FROM ssc_purchase_limit_items');await db.exec(purchaseLimitsSchema);await db.exec(purchaseLimitsSchema);
 await assert.rejects(begin(db,'a',['p0-copy']),/PURCHASE_LIMIT_REPEAT/);
 assert.equal((await db.query<{count:number}>('SELECT count(*)::int AS count FROM ssc_purchase_limit_items')).rows[0].count,1);
 },
};
// Each case uses an isolated in-memory PostgreSQL database; no network or live data.
test('purchase limits enforce payment and credit workflows in PostgreSQL',async t=>{
 for(const [name,run] of Object.entries(cases))await t.test(name,async()=>{const db=await fixture();try{await run(db);}finally{await db.close();}});
});
