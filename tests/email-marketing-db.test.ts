import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {inventoryDb} from '../lib/inventory-db';import {ensureEmail,preferenceWriteQuery} from '../lib/email/store';
test('email topics update independently and campaign queue IDs deduplicate (rolled back)',{skip:process.env.RUN_EMAIL_DB_TEST!=='1'},async()=>{
 await ensureEmail();const db=inventoryDb(),user='qa_campaign_'+randomUUID(),id='campaign:'+user;
 await assert.rejects(db.transaction([
  preferenceWriteQuery(user,true,'grails'),preferenceWriteQuery(user,false,'referrals'),preferenceWriteQuery(user,false,'member_deals'),preferenceWriteQuery(user,true,'member_deals'),
  db`INSERT INTO ssc_email_outbox(id,type,user_id,source) VALUES(${id},'referral_reminder',${user},'{}') ON CONFLICT DO NOTHING`,
  db`INSERT INTO ssc_email_outbox(id,type,user_id,source) VALUES(${id},'referral_reminder',${user},'{}') ON CONFLICT DO NOTHING`,
  db.query(`DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM ssc_email_preferences WHERE user_id='${user}' AND grails AND NOT referrals AND member_deals) THEN RAISE EXCEPTION 'TOPIC_PREFERENCES_CHANGED'; END IF; IF (SELECT count(*) FROM ssc_email_outbox WHERE id='${id}')<>1 THEN RAISE EXCEPTION 'CAMPAIGN_DUPLICATED'; END IF; RAISE EXCEPTION 'EXPECTED_SAFE_ROLLBACK'; END $$`),
 ]),/EXPECTED_SAFE_ROLLBACK/);
 assert.equal((await db`SELECT user_id FROM ssc_email_preferences WHERE user_id=${user}`).length,0);
 assert.equal((await db`SELECT id FROM ssc_email_outbox WHERE id=${id}`).length,0);
});
