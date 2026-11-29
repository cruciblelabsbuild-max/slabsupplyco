import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {ensureAffiliates} from '../lib/affiliates';
import {ensureCredit} from '../lib/store-credit';
import {inventoryDb} from '../lib/inventory-db';
test('credit payment, replay, overspend prevention and hold release are atomic (rolled back)',{skip:process.env.RUN_CREDIT_DB_TEST!=='1'},async()=>{
 await ensureCredit();const db=inventoryDb(),user='qa_credit_'+randomUUID(),first=randomUUID(),second=randomUUID(),hold=randomUUID(),slugA='inventory-qa-'+randomUUID(),slugB='inventory-qa-'+randomUUID(),slugC='inventory-qa-'+randomUUID();
 const payload=(amount:number)=>JSON.stringify({metadata:{card_cents:String(amount),membership_cents:'0',credit_cents:String(amount)}});
 const statements=[
 db`INSERT INTO ssc_wallet_entries(id,user_id,amount_cents,reason,source_id) VALUES(${user},${user},10000,'qa',${user})`,
 db`INSERT INTO ssc_inventory(slug) VALUES(${slugA}),(${slugB}),(${slugC})`,
 db`SELECT ssc_pay_credit_order(${first}::uuid,${user},'first',${[slugA]}::text[],${payload(6000)}::jsonb,6000,'{}'::jsonb) AS first`,
 db`SELECT ssc_pay_credit_order(${first}::uuid,${user},'first',${[slugA]}::text[],${payload(6000)}::jsonb,6000,'{}'::jsonb) AS retry`,
 db`SELECT ssc_wallet_balance(${user})::int AS balance,(SELECT count(*)::int FROM ssc_wallet_entries WHERE id=${'spend:'+first}) AS debits,(SELECT count(*)::int FROM ssc_credit_orders WHERE user_id=${user}) AS orders`,
 db.query(`DO $$ BEGIN BEGIN PERFORM ssc_pay_credit_order('${second}'::uuid,'${user}','second',ARRAY['${slugB}'],'${payload(6000)}'::jsonb,6000,'{}'::jsonb); RAISE EXCEPTION 'OVESPEND_NOT_BLOCKED'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%CREDIT_CHANGED%' THEN RAISE; END IF; END; END $$`),
 db`SELECT ssc_begin_credit_checkout(${hold}::uuid,${user},'hold',${[slugC]}::text[],${payload(3000)}::jsonb,2000000000,3000)`,
 db`SELECT ssc_wallet_balance(${user})::int AS held`,
 db`SELECT ssc_settle_credit_paid(${hold}::uuid,'cs_test_qa_fixture',false)`,
 db`SELECT ssc_wallet_balance(${user})::int AS released,(SELECT status FROM ssc_inventory WHERE slug=${slugB}) AS untouched,(SELECT status FROM ssc_inventory WHERE slug=${slugA}) AS purchased`,
 // Assertions below run inside the same transaction before an intentional rollback.
 ];
 const assertions=db.query(`DO $$ BEGIN
 IF ssc_wallet_balance('${user}')<>4000 THEN RAISE EXCEPTION 'WRONG_FINAL_BALANCE'; END IF;
 IF (SELECT count(*) FROM ssc_wallet_entries WHERE id='spend:${first}')<>1 OR (SELECT count(*) FROM ssc_credit_orders WHERE user_id='${user}')<>1 THEN RAISE EXCEPTION 'DUPLICATE_SPEND'; END IF;
 IF (SELECT status FROM ssc_inventory WHERE slug='${slugB}')<>'available' OR (SELECT status FROM ssc_inventory WHERE slug='${slugA}')<>'sold' THEN RAISE EXCEPTION 'WRONG_INVENTORY'; END IF;
 IF (SELECT status FROM ssc_credit_spend WHERE checkout_id='${hold}')<>'released' THEN RAISE EXCEPTION 'CREDIT_HOLD_NOT_RELEASED'; END IF;
 RAISE EXCEPTION 'EXPECTED_SAFE_ROLLBACK';
 END $$`);
 await assert.rejects(db.transaction([...statements,assertions],{isolationLevel:'Serializable'}),/EXPECTED_SAFE_ROLLBACK/);
 const remaining=await db`SELECT id FROM ssc_wallet_entries WHERE user_id=${user}`;assert.equal(remaining.length,0);
});

import {referralRewardQueries,referralReversalQueries} from '../lib/referrals';
import {creditRefundQueries} from '../lib/credit-orders';
test('referrals credit once, exclude self referrals and reverse once after a membership refund (rolled back)',{skip:process.env.RUN_CREDIT_DB_TEST!=='1'},async()=>{
 await ensureAffiliates();const db=inventoryDb(),referrer='qa_referrer_'+randomUUID(),invitee='qa_invitee_'+randomUUID(),suffix=randomUUID(),code='SLAB-'+suffix.replaceAll('-','').slice(0,12).toUpperCase();
 const input={invitee,code,invoiceId:'in_qa_'+suffix,subscriptionId:'sub_qa_'+suffix,chargeId:'ch_qa_'+suffix,paidCents:19900,membershipCents:9900};
 await assert.rejects(db.transaction([
  db`INSERT INTO ssc_referral_codes(user_id,code) VALUES(${referrer},${code})`,
  ...referralRewardQueries(input),...referralRewardQueries(input),
  ...referralRewardQueries({...input,invitee:referrer,invoiceId:'in_self_'+suffix,subscriptionId:'sub_self_'+suffix}),
  db.query(`DO $$ BEGIN IF ssc_wallet_balance('${referrer}')<>3000 OR (SELECT count(*) FROM ssc_referral_rewards WHERE code='${code}')<>1 THEN RAISE EXCEPTION 'REFERRAL_DUPLICATED_OR_SELF_AWARDED'; END IF; END $$`),
  // Refunding only cards from a membership-plus-cards invoice leaves the valid referral intact.
  ...referralReversalQueries({id:input.chargeId,disputed:false,amount_refunded:10000}),
  db.query(`DO $$ BEGIN IF ssc_wallet_balance('${referrer}')<>3000 THEN RAISE EXCEPTION 'CARD_REFUND_REVERSED_MEMBERSHIP_REWARD'; END IF; END $$`),
  ...referralReversalQueries({id:input.chargeId,disputed:false,amount_refunded:19900}),...referralReversalQueries({id:input.chargeId,disputed:false,amount_refunded:19900}),
  db.query(`DO $$ BEGIN IF ssc_wallet_balance('${referrer}')<>0 OR (SELECT count(*) FROM ssc_wallet_entries WHERE user_id='${referrer}')<>2 THEN RAISE EXCEPTION 'REFERRAL_REVERSAL_INCORRECT'; END IF; RAISE EXCEPTION 'EXPECTED_SAFE_ROLLBACK'; END $$`),
 ]),/EXPECTED_SAFE_ROLLBACK/);
 assert.equal((await db`SELECT code FROM ssc_referral_codes WHERE user_id=${referrer}`).length,0);
});
test('credit-funded order refunds return credit only once without restocking sold inventory (rolled back)',{skip:process.env.RUN_CREDIT_DB_TEST!=='1'},async()=>{
 await ensureCredit();const db=inventoryDb(),user='qa_refund_'+randomUUID(),id=randomUUID(),slug='inventory-qa-'+randomUUID(),order='credit_'+id,payload=JSON.stringify({metadata:{card_cents:'6000',credit_cents:'6000',membership_cents:'0'}});
 await assert.rejects(db.transaction([
  db`INSERT INTO ssc_wallet_entries(id,user_id,amount_cents,reason,source_id) VALUES(${user},${user},6000,'qa',${user})`,db`INSERT INTO ssc_inventory(slug) VALUES(${slug})`,
  db`SELECT ssc_pay_credit_order(${id}::uuid,${user},'refund',${[slug]}::text[],${payload}::jsonb,6000,'{}'::jsonb)`,
  ...creditRefundQueries(order,id,user,'qa_operator'),...creditRefundQueries(order,id,user,'qa_operator'),
  db.query(`DO $$ BEGIN IF ssc_wallet_balance('${user}')<>6000 OR (SELECT status FROM ssc_checkouts WHERE id='${id}')<>'refunded' OR (SELECT status FROM ssc_inventory WHERE slug='${slug}')<>'sold' THEN RAISE EXCEPTION 'CREDIT_REFUND_INCORRECT'; END IF; RAISE EXCEPTION 'EXPECTED_SAFE_ROLLBACK'; END $$`),
 ]),/EXPECTED_SAFE_ROLLBACK/);
});
