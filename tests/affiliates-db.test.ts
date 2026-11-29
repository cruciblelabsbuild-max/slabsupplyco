import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {inventoryDb} from '../lib/inventory-db';import {ensureAffiliates,affiliatePaymentQueries} from '../lib/affiliates';import {affiliateRewardQueries,referralRewardQueries,affiliateReversalQueries} from '../lib/referrals';
test('affiliate attribution, rate snapshots, payment idempotency, overspend and reversal carry-forward (rolled back)',{skip:process.env.RUN_AFFILIATE_DB_TEST!=='1'},async()=>{
 await ensureAffiliates();const db=inventoryDb(),id=randomUUID(),suffix=randomUUID(),user='qa_affiliate_'+suffix,code='QA-'+suffix.slice(0,8).toUpperCase(),memberCode='SLAB-'+suffix.replaceAll('-','').slice(0,12).toUpperCase(),payId=randomUUID(),overpayId=randomUUID();
 const input={invitee:user,code,invoiceId:'in_qa_'+suffix,subscriptionId:'sub_qa_'+suffix,chargeId:'ch_qa_'+suffix,paidCents:9900,membershipCents:9900};
 const payment={action:'payment' as const,id,requestId:payId,amountCents:3000,reference:'QA rollback only',paidOn:'2026-11-28'};
 await assert.rejects(db.transaction([
 db`INSERT INTO ssc_affiliates(id,name,commission_cents) VALUES(${id}::uuid,'QA rollback only',3000)`,db`INSERT INTO ssc_affiliate_codes(code,affiliate_id) VALUES(${code},${id}::uuid)`,
 ...affiliateRewardQueries(input),...affiliateRewardQueries(input),
 ...affiliateReversalQueries({id:input.chargeId,disputed:false,amount_refunded:0}),
 db`UPDATE ssc_affiliates SET commission_cents=4000 WHERE id=${id}::uuid`,
 db`INSERT INTO ssc_referral_codes(user_id,code) VALUES(${'referrer_'+suffix},${memberCode})`,...referralRewardQueries({...input,code:memberCode,invoiceId:'in_other_'+suffix,subscriptionId:'sub_other_'+suffix}),
 ...affiliatePaymentQueries(payment,'qa_admin'),...affiliatePaymentQueries(payment,'qa_admin'),...affiliatePaymentQueries({...payment,requestId:overpayId,amountCents:1},'qa_admin'),
 db.query(`DO $$ BEGIN IF (SELECT count(*) FROM ssc_affiliate_commissions WHERE invitee_id='${user}')<>1 OR (SELECT amount_cents FROM ssc_affiliate_commissions WHERE invitee_id='${user}')<>3000 THEN RAISE EXCEPTION 'COMMISSION_NOT_SNAPSHOTTED'; END IF; IF EXISTS(SELECT 1 FROM ssc_referral_rewards WHERE invitee_id='${user}') OR EXISTS(SELECT 1 FROM ssc_wallet_entries WHERE user_id='referrer_${suffix}') THEN RAISE EXCEPTION 'MEMBER_REWARD_STACKED'; END IF; IF (SELECT count(*) FROM ssc_affiliate_payments WHERE affiliate_id='${id}')<>1 OR EXISTS(SELECT 1 FROM ssc_affiliate_payments WHERE id='${overpayId}') THEN RAISE EXCEPTION 'PAYOUT_GUARD_FAILED'; END IF; END $$`),
 ...affiliateReversalQueries({id:input.chargeId,disputed:false,amount_refunded:9900}),
 ...affiliateReversalQueries({id:input.chargeId,disputed:false,amount_refunded:9900}),
 ...affiliatePaymentQueries({...payment,requestId:randomUUID(),amountCents:1},'qa_admin'),
 db.query(`DO $$ BEGIN IF (SELECT coalesce(sum(amount_cents),0) FROM ssc_affiliate_commissions WHERE affiliate_id='${id}' AND reversed_at IS NULL)-(SELECT coalesce(sum(amount_cents),0) FROM ssc_affiliate_payments WHERE affiliate_id='${id}')<>-3000 THEN RAISE EXCEPTION 'REVERSAL_CARRY_FORWARD_FAILED'; END IF; RAISE EXCEPTION 'EXPECTED_SAFE_ROLLBACK'; END $$`),
 ]),/EXPECTED_SAFE_ROLLBACK/);
 assert.equal((await db`SELECT id FROM ssc_affiliates WHERE id=${id}::uuid`).length,0);
});

test('tracking-only codes preserve discount settings and conversions without creating store credit (rolled back)',{skip:process.env.RUN_AFFILIATE_DB_TEST!=='1'},async()=>{
 await ensureAffiliates();const db=inventoryDb(),id=randomUUID(),suffix=randomUUID(),user='qa_track_'+suffix,code='QA-'+suffix.slice(0,8).toUpperCase();
 const input={invitee:user,code,invoiceId:'in_track_'+suffix,subscriptionId:'sub_track_'+suffix,chargeId:'ch_track_'+suffix,paidCents:8900,membershipCents:8900};
 await assert.rejects(db.transaction([
 db`INSERT INTO ssc_affiliates(id,name,commission_cents) VALUES(${id}::uuid,'QA rollback only',0)`,db`INSERT INTO ssc_affiliate_codes(code,affiliate_id,discount_cents) VALUES(${code},${id}::uuid,1000)`,...affiliateRewardQueries(input),...affiliateRewardQueries(input),
 db.query(`DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM ssc_affiliate_codes WHERE code='${code}' AND discount_cents=1000) OR (SELECT count(*) FROM ssc_affiliate_commissions WHERE invitee_id='${user}' AND amount_cents=0 AND membership_cents=8900)<>1 THEN RAISE EXCEPTION 'TRACKING_ONLY_FAILED'; END IF; IF EXISTS(SELECT 1 FROM ssc_wallet_entries WHERE source_id='${input.invoiceId}') THEN RAISE EXCEPTION 'UNWANTED_STORE_CREDIT'; END IF; RAISE EXCEPTION 'EXPECTED_SAFE_ROLLBACK'; END $$`),
 ]),/EXPECTED_SAFE_ROLLBACK/);assert.equal((await db`SELECT id FROM ssc_affiliates WHERE id=${id}::uuid`).length,0);
});
