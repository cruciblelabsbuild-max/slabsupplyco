import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {randomUUID} from 'node:crypto';
import {approvedPriceCheck,cardDiscountPlan,priceCheckCards,reconcileSeenPriceChecks,type PriceCheckOffers} from '../lib/price-check-core';
import {bagCheckoutParams} from '../lib/bag-checkout';
import {bagOrderFromSession} from '../lib/member-orders';
import {memberSelection} from '../lib/member-selection';
import {priceChecksSchema,writePriceCheckOfferSql} from '../db/price-checks/schema';
import {inventorySchema} from '../db/inventory/schema';
import {creditSchema} from '../db/credit/schema';
import type Stripe from 'stripe';
const offer=(slug:string,originalCents=1100,discountCents=50)=>({slug,originalCents,discountCents,finalCents:originalCents-discountCents,retailCents:1200,expiresAt:'2099-01-01T00:00:00Z'});
test('new price checks round extra discounts down to dollars without exceeding approval, percentage cap or private floor',()=>{
 assert.equal(approvedPriceCheck(14300,715,50),700);
 assert.equal(approvedPriceCheck(61400,1842,50),1800);
 assert.equal(approvedPriceCheck(2100,105,50),100);
 assert.equal(approvedPriceCheck(1100,55,50),0);
 assert.equal(approvedPriceCheck(14300,715,13950),300);
 assert.equal(approvedPriceCheck(14300,715,14250),0);
 assert.equal(approvedPriceCheck(1100,1.1,0),0);
 assert.equal(approvedPriceCheck(1100,50,1100),0);
 const cards=memberSelection.slice(0,2),prices=Object.fromEntries(cards.map((c,i)=>[c.productSlug,{retail:i?120:156,member:i?100:143}]));
 const discount=approvedPriceCheck(14300,715,50),checks={[cards[0].productSlug]:offer(cards[0].productSlug,14300,discount)};
 const params=bagCheckoutParams({slugs:cards.map(c=>c.slug),prices,priceChecks:checks,membership:false,creditCents:3600,priceId:'price_annual',origin:'https://www.slabsupply.co',userId:'user',customerId:'cus_user',reservationId:randomUUID(),expiresAt:2000000000});
 assert.equal(params.metadata?.card_cents,'23600');
 assert.equal(params.metadata?.price_check_discount_cents,'700');
 assert.equal(params.line_items!.reduce((n,l)=>n+Number(l.price_data?.unit_amount),0),20000);
 const reduced=priceCheckCards([{slug:cards[0].slug,productSlug:cards[0].productSlug,member:143,retail:156}],checks);
 assert.equal(reduced[0].member,136);assert.equal(reduced[0].retail-reduced[0].member,20);
});
test('mixed bag reductions apply only to approved copies, preserve retail/catalog prices, and never stack with a code',()=>{
 const cards=[{slug:'copy-a',productSlug:'a',member:11,retail:12},{slug:'copy-b',productSlug:'b',member:100,retail:120},{slug:'copy-a2',productSlug:'a',member:11,retail:12}],offers={a:offer('a')};
 const plan=cardDiscountPlan(cards,offers);assert.equal(plan.totalCents,12100);assert.equal(plan.discountCents,100);const discounted=priceCheckCards(cards,plan.priceChecks);assert.deepEqual(discounted.map(c=>c.member),[10.5,100,10.5]);assert.deepEqual(cards.map(c=>c.member),[11,100,11]);assert.deepEqual(discounted.map(c=>c.retail),[12,120,12]);
 const promo={kind:'cards' as const,code:'FIRSTCARD',subtotalCents:12200,totalCents:10980,discountCents:1220,percentBps:1000,capCents:2000,revision:1,firstOrderOnly:true};const best=cardDiscountPlan(cards,offers,promo);assert.equal(best.totalCents,10980);assert.equal(best.promo?.code,'FIRSTCARD');assert.deepEqual(best.priceChecks,{});
 const smaller=cardDiscountPlan(cards,offers,{...promo,totalCents:12150,discountCents:50});assert.equal(smaller.totalCents,12100);assert.equal(smaller.promo,undefined);
 assert.equal(cardDiscountPlan([{...cards[0],member:12}],offers).discountCents,0);assert.equal(priceCheckCards(cards,{a:{...offer('a'),discountCents:500,finalCents:600}})[0].member,11);
});
test('session offers persist across refresh and identity changes; a new session warns before standard-price payment',()=>{
 const offers={a:offer('a')},first=reconcileSeenPriceChecks({},'browser-one',['a'],offers);assert.equal(first.expired,false);
 assert.equal(reconcileSeenPriceChecks(first.seen,'browser-one',['a'],offers).expired,false);
 const expired=reconcileSeenPriceChecks(first.seen,'browser-two',['a'],{});assert.equal(expired.expired,true);assert.equal(cardDiscountPlan([{slug:'a',member:11,retail:12}],{}).totalCents,1100);
 assert.equal(reconcileSeenPriceChecks(first.seen,'browser-one',['a'],{}).expired,true);assert.equal(reconcileSeenPriceChecks({},'browser-two',['a'],{}).expired,false);
});
test('Stripe quote, parsed order, immutable original price and credit allocation agree to the cent',()=>{
 const cards=memberSelection.slice(0,2),prices=Object.fromEntries(cards.map((c,i)=>[c.productSlug,{retail:i?120:12,member:i?100:11}])),checks:PriceCheckOffers={[cards[0].productSlug]:offer(cards[0].productSlug)};
 const input={slugs:cards.map(c=>c.slug),prices,priceChecks:checks,membership:false,creditCents:1000,priceId:'price_annual',origin:'https://www.slabsupply.co',userId:'user',customerId:'cus_user',reservationId:randomUUID(),expiresAt:2000000000};
 const p=bagCheckoutParams(input);assert.equal(p.metadata?.card_cents,'11050');assert.equal(p.metadata?.price_check_discount_cents,'50');assert.equal(p.line_items?.reduce((s,l)=>s+Number(l.price_data?.unit_amount),0),10050);
 const data=p.line_items![0].price_data!.product_data!.metadata!;assert.equal(data.original_member_cents,'1100');assert.equal(data.extra_discount_cents,'50');assert.equal(data.final_card_cents,'1050');assert.equal(data.retail_cents,'1200');
 const session={id:'cs_test_check',created:1,livemode:false,status:'complete',payment_status:'paid',currency:'usd',client_reference_id:'user',amount_subtotal:10050,amount_total:10050,metadata:p.metadata,total_details:{amount_discount:0}} as unknown as Stripe.Checkout.Session;
 const lines=p.line_items!.map(l=>({quantity:1,amount_subtotal:l.price_data!.unit_amount,price:{product:{name:l.price_data!.product_data!.name,metadata:l.price_data!.product_data!.metadata}}})) as unknown as Stripe.LineItem[];
 const order=bagOrderFromSession(session,lines,'user');assert.equal(order?.cardCents,11050);assert.equal(order?.items[0].cardCents,1050);assert.equal(order?.items[0].originalMemberCents,1100);assert.equal(order?.items[0].extraDiscountCents,50);assert.equal(order?.creditUsedCents,1000);
 const combined=bagCheckoutParams({...input,membership:true,creditCents:0});assert.deepEqual(combined.line_items![0],{price:'price_annual',quantity:1});assert.equal(combined.metadata?.card_cents,'11050');
 // An already-created Stripe payload is a snapshot, independent of later catalog edits.
 prices[cards[0].productSlug].member=20;assert.equal(p.metadata?.card_cents,'11050');assert.equal(p.line_items![0].price_data!.product_data!.metadata!.final_card_cents,'1050');
});
test('saved offers are idempotent, isolated by browser, expire, and only record one reveal',async()=>{
 const db=new PGlite();try{await db.exec(inventorySchema);for(const sql of priceChecksSchema)await db.exec(sql);for(const sql of priceChecksSchema)await db.exec(sql);await db.exec("INSERT INTO ssc_inventory(slug) VALUES('inventory-check')");
 const insert=()=>db.exec("INSERT INTO ssc_price_check_offers(session_hash,product_slug,original_cents,discount_cents,final_cents,retail_cents,review_revision) VALUES('session-a','inventory-check',1100,50,1050,1200,1) ON CONFLICT DO NOTHING");await Promise.all([insert(),insert()]);assert.equal((await db.query('SELECT * FROM ssc_price_check_offers')).rows.length,1);assert.equal((await db.query("SELECT * FROM ssc_price_check_offers WHERE session_hash='session-b'")).rows.length,0);
 const reveal=()=>db.exec("WITH revealed AS(UPDATE ssc_price_check_offers SET revealed_at=now() WHERE session_hash='session-a' AND product_slug='inventory-check' AND revealed_at IS NULL AND expires_at>now() RETURNING product_slug) INSERT INTO ssc_price_check_events(session_hash,product_slug,event) SELECT 'session-a',product_slug,'reveal' FROM revealed");await reveal();await reveal();assert.equal((await db.query("SELECT * FROM ssc_price_check_events WHERE event='reveal'")).rows.length,1);
 await db.exec("UPDATE ssc_price_check_offers SET expires_at=now()-interval '1 second'");assert.equal((await db.query('SELECT * FROM ssc_price_check_offers WHERE expires_at>now()')).rows.length,0);
 await assert.rejects(db.exec("INSERT INTO ssc_price_check_offers(session_hash,product_slug,original_cents,discount_cents,final_cents,retail_cents,review_revision) VALUES('forged','inventory-check',1100,100,1000,1200,1)"));
 }finally{await db.close();}
});
test('fully credit-funded discounted orders spend the recorded net price once and remove inventory',async()=>{
 const db=new PGlite();try{await db.exec(inventorySchema);await db.exec('CREATE TABLE ssc_trade_credit(user_id text,amount_cents integer,status text,currency text)');await db.exec(creditSchema);await db.exec("INSERT INTO ssc_inventory(slug) VALUES('inventory-check');INSERT INTO ssc_wallet_entries(id,user_id,amount_cents,reason,source_id) VALUES('fund','user',2000,'test','test')");
 const id=randomUUID(),snapshot={items:[{slug:'inventory-check',originalMemberCents:1100,extraDiscountCents:50,cardCents:1050,retailCents:1200}],cardCents:1050,creditUsedCents:1050},payload={metadata:{kind:'credit-order-v1',card_cents:'1050',membership_cents:'0',credit_cents:'1050',price_check_discount_cents:'50'}};
 const pay=()=>db.query('SELECT ssc_pay_credit_order($1,$2,$3,$4,$5,1050,$6) AS result',[id,'user','same',['inventory-check'],JSON.stringify(payload),JSON.stringify(snapshot)]);await pay();await pay();assert.equal((await db.query<{balance:number}>("SELECT ssc_wallet_balance('user') AS balance")).rows[0].balance,950);assert.equal((await db.query("SELECT * FROM ssc_wallet_entries WHERE reason='purchase'")).rows.length,1);assert.equal((await db.query<{status:string}>("SELECT status FROM ssc_inventory WHERE slug='inventory-check'")).rows[0].status,'sold');const stored=(await db.query<{snapshot:typeof snapshot}>('SELECT snapshot FROM ssc_credit_orders')).rows[0].snapshot;assert.deepEqual(stored,snapshot);
 }finally{await db.close();}
});

test('an expired or repriced browser quote renews while current repeat requests preserve its promise',async()=>{
 const db=new PGlite();try{
  await db.exec(inventorySchema);for(const sql of priceChecksSchema)await db.exec(sql);
  await db.exec("INSERT INTO ssc_inventory(slug) VALUES('renew-check')");
  await db.exec("INSERT INTO ssc_price_check_offers(session_hash,product_slug,original_cents,discount_cents,final_cents,retail_cents,review_revision,created_at,expires_at,revealed_at) VALUES('browser','renew-check',10000,300,9700,12000,1,now()-interval '2 days',now()-interval '1 day',now()-interval '2 days')");
  const read=async()=> (await db.query<any>("SELECT * FROM ssc_price_check_offers WHERE session_hash='browser' AND product_slug='renew-check'")).rows[0];
  const write=(original=10000,discount=300,retail=12000,revision=2)=>db.query(writePriceCheckOfferSql,['browser','renew-check',original,discount,original-discount,retail,revision]);
  const old=await read();await Promise.all([write(),write()]);const renewed=await read();
  assert.equal(renewed.discount_cents,300);assert.equal(renewed.final_cents,9700);assert.equal(renewed.review_revision,2);assert.equal(renewed.revealed_at,null);
  assert.ok(renewed.created_at>old.created_at);assert.ok(renewed.expires_at>new Date());
  await db.exec("UPDATE ssc_price_check_offers SET revealed_at=now() WHERE session_hash='browser'");const current=await read();
  await Promise.all([write(10000,400,12000,3),write(10000,400,12000,3)]);const repeat=await read();
  assert.deepEqual(repeat,current); // No renewed lifetime, repricing, or duplicate reveal for a valid quote.
  await write(9000,200,12000,4);const repriced=await read();
  assert.equal(repriced.original_cents,9000);assert.equal(repriced.final_cents,8800);assert.equal(repriced.review_revision,4);assert.equal(repriced.revealed_at,null);
  await db.exec("UPDATE ssc_price_check_offers SET revealed_at=now() WHERE session_hash='browser'");
  await write(9000,200,11000,5);const retailChanged=await read();
  assert.equal(retailChanged.retail_cents,11000);assert.equal(retailChanged.review_revision,5);assert.equal(retailChanged.revealed_at,null);
  assert.equal((await db.query('SELECT * FROM ssc_price_check_offers')).rows.length,1);
 }finally{await db.close();}
});
