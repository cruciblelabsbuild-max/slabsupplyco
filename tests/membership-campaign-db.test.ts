import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {inventorySchema} from '../db/inventory/schema';
import {cardOffersSchema} from '../db/card-offers/schema';
import {bagCheckoutParams} from '../lib/bag-checkout';
import {bagCards,bagTotals} from '../lib/bag';
import {cardOfferDiscount,type CardOfferQuote} from '../lib/card-offer-core';
import {creditSchema} from '../db/credit/schema';
import {membershipCampaignSchema} from '../db/membership-campaign/schema';
import {campaignOfferMetadata} from '../lib/membership-campaign-core';
const id=(n:number)=>`70000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const payload={metadata:{...campaignOfferMetadata('prod_annual'),membership:'founding-annual',credit_cents:'0',card_cents:'0'}};
async function fixture(at='2026-12-10T12:00:00Z'){
 const db=new PGlite();await db.exec(inventorySchema);await db.exec('CREATE TABLE ssc_trade_credit(user_id text,amount_cents integer,status text,currency text)');await db.exec(creditSchema);await db.exec('CREATE TABLE ssc_affiliate_codes(code text PRIMARY KEY)');await db.exec(cardOffersSchema);
 // Freeze only the database clock; exercise the production checkout and settlement functions unchanged.
 await db.exec(membershipCampaignSchema.replaceAll('clock_timestamp()',`TIMESTAMPTZ '${at}'`));return db;
}
async function begin(db:PGlite,n:number,user='user_one',hash='same',data=payload){return (await db.query<{checkout:{id:string}}>('SELECT ssc_begin_membership_campaign_checkout($1,$2,$3,ARRAY[]::text[],$4,2000000000,0) AS checkout',[id(n),user,hash,JSON.stringify(data)])).rows[0].checkout;}

test('concurrent signup retries share one quote/session; cancellation permits retry; paid webhook replay redeems once',async()=>{
 const db=await fixture();try{
  const [a,b]=await Promise.all([begin(db,1),begin(db,2)]);assert.equal(a.id,b.id);assert.equal((await db.query('SELECT * FROM ssc_checkouts')).rows.length,1);assert.equal((await db.query('SELECT * FROM ssc_membership_campaign_redemptions')).rows.length,0);
  await assert.rejects(()=>begin(db,3,'user_one','different'),/CHECKOUT_ALREADY_OPEN/);
  await db.query('SELECT ssc_settle_credit_paid($1,$2,false)',[a.id,'cs_test_canceled']);
  const retried=await begin(db,3,'user_one','retry');assert.equal(retried.id,id(3));
  for(let i=0;i<2;i++)assert.equal((await db.query<{status:string}>('SELECT ssc_settle_membership_campaign_paid($1,$2) AS status',[id(3),'cs_test_paid'])).rows[0].status,'paid');
  const redeemed=(await db.query<{membership_cents:number}>('SELECT * FROM ssc_membership_campaign_redemptions')).rows;assert.equal(redeemed.length,1);assert.equal(redeemed[0].membership_cents,8900);
  await assert.rejects(()=>begin(db,4),/MEMBERSHIP_CAMPAIGN_INELIGIBLE/);
  await db.query("UPDATE ssc_checkouts SET status='refunded' WHERE id=$1",[id(3)]);await assert.rejects(()=>begin(db,4),/MEMBERSHIP_CAMPAIGN_INELIGIBLE/);
 }finally{await db.close();}
});

test('a prior regular paid membership blocks SLAB10 and malformed/stacked/expired offers never open checkout',async()=>{
 const db=await fixture();try{
  const paid={metadata:{membership:'founding-annual',membership_cents:'14900'}};
  await db.query(`INSERT INTO ssc_checkouts(id,user_id,cart_hash,slugs,payload,status,session_id,expires_at) VALUES($1,'returning','old',ARRAY[]::text[],$2,'paid','cs_prior',2000000000)`,[id(8),JSON.stringify(paid)]);
  await assert.rejects(()=>begin(db,9,'returning'),/MEMBERSHIP_CAMPAIGN_INELIGIBLE/);
  await db.query(`INSERT INTO ssc_checkouts(id,user_id,cart_hash,slugs,payload,status,session_id,expires_at) VALUES($1,'monthly-returning','old-monthly',ARRAY[]::text[],$2,'paid','cs_prior_monthly',2000000000)`,[id(18),JSON.stringify({metadata:{membership:'monthly',membership_plan:'monthly',membership_cents:'1999',membership_discount_cents:'400'}})]);
  await assert.rejects(()=>begin(db,19,'monthly-returning'),/MEMBERSHIP_CAMPAIGN_INELIGIBLE/);
  for(const patch of [{referral_code:'AFFILIATE'},{membership_discount_cents:'5000'},{membership_campaign_code:'OTHER'},{membership_cents:'10000'},{membership_campaign_expires_at:'1900000000000'}])await assert.rejects(()=>begin(db,10,'new','new',{metadata:{...payload.metadata,...patch}}),/MEMBERSHIP_CAMPAIGN_/);
 }finally{await db.close();}
 const expired=await fixture('2027-01-01T05:00:00Z');try{await assert.rejects(()=>begin(expired,11),/MEMBERSHIP_CAMPAIGN_EXPIRED/);assert.equal((await expired.query('SELECT * FROM ssc_checkouts')).rows.length,0);}finally{await expired.close();}
});


test('dual offers share atomic checkout and retain independent FIRSTCARD caps plus one membership redemption',async()=>{
 const db=await fixture();try{
  const slugs=[bagCards[0].slug],totals=bagTotals(slugs),discountCents=cardOfferDiscount(totals.memberCents,{percentBps:1000,capCents:2000});
  for(const slug of slugs)await db.query('INSERT INTO ssc_inventory(slug) VALUES($1)',[slug]);
  await db.exec("INSERT INTO ssc_card_offers(code,percent_bps,cap_cents,max_uses,created_by) VALUES('FIRSTCARD',1000,2000,1,'qa')");
  const cardOffer:CardOfferQuote={kind:'cards',code:'FIRSTCARD',discountCents,subtotalCents:totals.memberCents,totalCents:totals.memberCents-discountCents,percentBps:1000,capCents:2000,revision:1,firstOrderOnly:true};
  const params=bagCheckoutParams({slugs,membership:true,priceId:'price_annual',origin:'https://www.slabsupply.co',userId:'user_dual',customerId:'cus_one',reservationId:id(20),expiresAt:2000000000,membershipOffer:campaignOfferMetadata('prod_annual'),cardOffer});
  const open=async(n:number,user='user_dual')=>(await db.query<{checkout:{id:string}}> ('SELECT ssc_begin_membership_campaign_checkout($1,$2,$3,$4::text[],$5::jsonb,2000000000,0) AS checkout',[id(n),user,'dual',slugs,JSON.stringify(params)])).rows[0].checkout;
  const first=await open(20),retry=await open(21);assert.equal(first.id,retry.id);assert.equal((await db.query('SELECT * FROM ssc_card_offer_claims')).rows.length,1);assert.equal((await db.query('SELECT * FROM ssc_membership_campaign_redemptions')).rows.length,0);
  await assert.rejects(()=>open(22,'another'),/CARD_OFFER_LIMIT/);
  await db.query('SELECT ssc_settle_membership_campaign_paid($1,$2)',[first.id,'cs_test_dual']);await db.query('SELECT ssc_settle_membership_campaign_paid($1,$2)',[first.id,'cs_test_dual']);
  const claims=(await db.query<{discount_cents:number}>('SELECT discount_cents FROM ssc_card_offer_claims')).rows;assert.equal(claims.length,1);assert.equal(claims[0].discount_cents,discountCents);
  const memberships=(await db.query<{membership_cents:number}>('SELECT membership_cents FROM ssc_membership_campaign_redemptions')).rows;assert.equal(memberships.length,1);assert.equal(memberships[0].membership_cents,8900);
  assert.equal((await db.query<{status:string}>('SELECT status FROM ssc_checkouts WHERE id=$1',[first.id])).rows[0].status,'paid');
 }finally{await db.close();}
});
