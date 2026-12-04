import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {randomUUID} from 'node:crypto';
import {inventorySchema} from '../db/inventory/schema';
import {creditSchema} from '../db/credit/schema';
import {affiliateSchema} from '../db/affiliates/schema';
import {cardOffersSchema} from '../db/card-offers/schema';
import {cardOfferDiscount,cardOfferInput,allocateCardOffer,type CardOfferQuote} from '../lib/card-offer-core';
import {bagCheckoutParams} from '../lib/bag-checkout';
import {bagOrderFromSession} from '../lib/member-orders';
import {memberSelection} from '../lib/member-selection';
import type Stripe from 'stripe';
const offerInput={action:'create',code:'firstcard',label:'First card order',percent:'10',cap:'20',expiresAt:null,maxUses:'',perMemberLimit:'1',firstOrderOnly:true,active:true};
test('card offer input validates percentage, cap, expiration and redemption limits',()=>{
 const parsed=cardOfferInput(offerInput);assert.equal(parsed.code,'FIRSTCARD');assert.equal(parsed.percentBps,1000);assert.equal(parsed.capCents,2000);assert.equal(parsed.maxUses,null);
 for(const patch of [{code:'SLAB-ABCD'},{code:'bad code'},{percent:'100'},{percent:'0'},{percent:'1e1'},{cap:'0'},{maxUses:'-1'},{perMemberLimit:'1.5'},{expiresAt:'bad'},{firstOrderOnly:'true'}])assert.throws(()=>cardOfferInput({...offerInput,...patch}));
 assert.equal(cardOfferDiscount(15000,parsed),1500);assert.equal(cardOfferDiscount(40000,parsed),2000);
});
test('discount allocations preserve cents across multiple cards and stay separate from store credit',()=>{
 const cards=[{member:11},{member:16},{member:31}],discount=cardOfferDiscount(5800,{percentBps:1000,capCents:2000}),allocated=allocateCardOffer(cards,discount);
 assert.equal(discount,580);assert.equal(allocated.reduce((n,c)=>n+Math.round(c.member*100),0),5220);assert.equal(allocated.reduce((n,c)=>n+c.cardDiscountCents,0),580);assert.deepEqual(cards.map(c=>c.member),[11,16,31]);assert.throws(()=>allocateCardOffer(cards,5800));
});
test('combined Stripe checkout excludes membership from card discounts and order parsing retains the reduced card charge',()=>{
 const cards=memberSelection.slice(0,2),prices=Object.fromEntries(cards.map((c,i)=>[c.productSlug,{retail:i?280:180,member:i?250:150}]));
 const quote:CardOfferQuote={kind:'cards',code:'FIRSTCARD',subtotalCents:40000,totalCents:38000,discountCents:2000,percentBps:1000,capCents:2000,revision:1,firstOrderOnly:true};
 const params=bagCheckoutParams({slugs:cards.map(c=>c.slug),prices,membership:true,cardOffer:quote,creditCents:3000,priceId:'price_annual',origin:'https://www.slabsupply.co',userId:'user',customerId:'cus_user',reservationId:randomUUID(),expiresAt:2000000000});
 assert.deepEqual(params.line_items?.[0],{price:'price_annual',quantity:1});assert.equal(params.metadata?.membership_cents,'14900');assert.equal(params.metadata?.card_cents,'38000');assert.equal(params.metadata?.card_original_cents,'40000');assert.equal(params.metadata?.card_discount_cents,'2000');
 const amounts=params.line_items!.slice(1).reduce((n,l)=>n+Number(l.price_data?.unit_amount),0);assert.equal(amounts,35000);
 const membershipDiscount=Number(params.metadata?.membership_discount_cents||0),session={id:'cs_test_offer',created:1,livemode:false,status:'complete',payment_status:'paid',currency:'usd',client_reference_id:'user',amount_subtotal:49900,amount_total:49900-membershipDiscount,total_details:{amount_discount:membershipDiscount},metadata:params.metadata} as unknown as Stripe.Checkout.Session;
 const lines=params.line_items!.slice(1).map(l=>({quantity:1,amount_subtotal:l.price_data!.unit_amount,price:{product:{name:l.price_data!.product_data!.name,metadata:l.price_data!.product_data!.metadata}}})) as unknown as Stripe.LineItem[];
 const order=bagOrderFromSession(session,lines,'user');assert.equal(order?.cardCents,38000);assert.equal(order?.membershipCents,14900-membershipDiscount);assert.equal(order?.creditUsedCents,3000);
});
async function database(){const db=new PGlite();await db.exec(inventorySchema);await db.exec('CREATE TABLE ssc_trade_credit(user_id text,amount_cents integer,status text,currency text)');await db.exec(creditSchema);await db.exec(affiliateSchema);await db.exec(cardOffersSchema);await db.exec(cardOffersSchema);return db;}
async function insertOffer(db:PGlite,code:string,first=false,max:number|null=null,per=1){await db.query(`INSERT INTO ssc_card_offers(code,percent_bps,cap_cents,max_uses,per_member_limit,first_order_only,created_by) VALUES($1,1000,2000,$2,$3,$4,'admin')`,[code,max,per,first]);}
const payload=(code:string)=>({metadata:{kind:'bag-order-v2',card_offer_code:code,card_offer_revision:'1',card_original_cents:'10000',card_discount_cents:'1000',card_cents:'9000',membership_cents:'0',credit_cents:'0'}});
async function begin(db:PGlite,code:string,user:string,id=randomUUID(),hash=user,custom=payload(code),slugs=[`inventory-${user}`]){
 for(const slug of slugs)await db.query('INSERT INTO ssc_inventory(slug) VALUES($1) ON CONFLICT DO NOTHING',[slug]);
 return (await db.query<{checkout:{id:string}}>('SELECT ssc_begin_card_offer_checkout($1,$2,$3,$4,$5,2000000000,0) AS checkout',[id,user,hash,slugs,JSON.stringify(custom)])).rows[0].checkout;
}
test('redemption holds are atomic, capped, idempotent and released after abandoned checkout; successful/refunded uses stay consumed',async()=>{
 const db=await database();try{
  await insertOffer(db,'LIMITED',false,1);
  const a=await begin(db,'LIMITED','a'),retry=await begin(db,'LIMITED','a');assert.equal(a.id,retry.id);
  assert.equal((await db.query('SELECT * FROM ssc_card_offer_claims')).rows.length,1);
  await assert.rejects(begin(db,'LIMITED','b'),/CARD_OFFER_LIMIT/);
  await db.query('SELECT ssc_settle_credit_paid($1,$2,false)',[a.id,'cs_abandoned']);
  const b=await begin(db,'LIMITED','b');await db.query('SELECT ssc_settle_credit_paid($1,$2,true)',[b.id,'cs_paid']);
  await db.query(`UPDATE ssc_checkouts SET status='refunded' WHERE id=$1`,[b.id]);
  await assert.rejects(begin(db,'LIMITED','c'),/CARD_OFFER_LIMIT/);
  await insertOffer(db,'FIRST',true);await assert.rejects(begin(db,'FIRST','b'),/CARD_OFFER_FIRST_ORDER/);
  const attempts=await Promise.allSettled([begin(db,'FIRST','fresh'),begin(db,'FIRST','fresh')]);assert.ok(attempts.every(r=>r.status==='fulfilled'));assert.equal((await db.query("SELECT * FROM ssc_card_offer_claims WHERE code='FIRST'")).rows.length,1);
  await insertOffer(db,'REPEAT',false,null,2);for(const n of [1,2]){const r=await begin(db,'REPEAT','repeat',randomUUID(),'repeat-'+n,payload('REPEAT'),['inventory-repeat-'+n]);await db.query('SELECT ssc_settle_credit_paid($1,$2,true)',[r.id,'cs_repeat_'+n]);}await assert.rejects(begin(db,'REPEAT','repeat',randomUUID(),'repeat-3',payload('REPEAT'),['inventory-repeat-3']),/CARD_OFFER_LIMIT/);
 }finally{await db.close();}
});
test('expiration, pause, revision and amount tampering fail closed; codes cannot collide with membership offers',async()=>{
 const db=await database();try{
  await insertOffer(db,'EXPIRING');await db.exec("UPDATE ssc_card_offers SET expires_at=now()-interval '1 minute' WHERE code='EXPIRING'");await assert.rejects(begin(db,'EXPIRING','expired'),/CARD_OFFER_UNAVAILABLE/);
  await insertOffer(db,'PAUSED');await db.exec("UPDATE ssc_card_offers SET active=false WHERE code='PAUSED'");await assert.rejects(begin(db,'PAUSED','paused'),/CARD_OFFER_UNAVAILABLE/);
  await insertOffer(db,'VALID');for(const patch of [{card_offer_revision:'2'},{card_discount_cents:'2000'},{card_cents:'100'},{card_original_cents:'-1'}])await assert.rejects(begin(db,'VALID','forged',randomUUID(),'forged',{metadata:{...payload('VALID').metadata,...patch}}),/CARD_OFFER_CHANGED/);
  await assert.rejects(begin(db,'VALID','no-cards',randomUUID(),'no-cards',payload('VALID'),[]),/CARD_OFFER_NO_CARDS/);
  const partner=randomUUID();await db.query("INSERT INTO ssc_affiliates(id,name,commission_cents) VALUES($1,'Partner',0)",[partner]);await assert.rejects(db.query("INSERT INTO ssc_affiliate_codes(code,affiliate_id) VALUES('VALID',$1)",[partner]),/OFFER_CODE_EXISTS/);
  await db.query("INSERT INTO ssc_affiliate_codes(code,affiliate_id) VALUES('MEMBER',$1)",[partner]);await assert.rejects(insertOffer(db,'MEMBER'),/OFFER_CODE_EXISTS/);
 }finally{await db.close();}
});
test('credit-funded card offers spend only the reduced amount, redeem once, and replay safely',async()=>{
 const db=await database();try{
  await insertOffer(db,'FIRSTCARD',true);const id=randomUUID(),user='credit-user',slug='inventory-credit-card';await db.query('INSERT INTO ssc_inventory(slug) VALUES($1)',[slug]);await db.query("INSERT INTO ssc_wallet_entries(id,user_id,amount_cents,reason,source_id) VALUES('fund',$1,10000,'test','test')",[user]);
  const body={metadata:{...payload('FIRSTCARD').metadata,credit_cents:'9000'}};
  const pay=()=>db.query<{result:{id:string}}> ('SELECT ssc_pay_card_offer_credit_order($1,$2,$3,$4,$5,9000,$6) AS result',[id,user,'same-hash',[slug],JSON.stringify(body),'{}']);
  const first=await pay(),second=await pay();assert.equal(first.rows[0].result.id,second.rows[0].result.id);
  assert.equal((await db.query<{balance:string}>('SELECT ssc_wallet_balance($1) AS balance',[user])).rows[0].balance,1000);
  assert.equal((await db.query('SELECT * FROM ssc_card_offer_claims')).rows.length,1);assert.equal((await db.query("SELECT * FROM ssc_wallet_entries WHERE reason='purchase'")).rows.length,1);
 }finally{await db.close();}
});
