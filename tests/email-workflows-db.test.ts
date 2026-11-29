import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {inventoryDb} from '../lib/inventory-db';
import {ensureShipping} from '../lib/shipping/store';
import {ensureTickets} from '../lib/tickets/store';
import {workflowEmailQueries,offerEmailQuery} from '../lib/email/events';
test('committed workflow actions enqueue the correct notices once, and historical activity is excluded (rolled back)',{skip:process.env.RUN_EMAIL_DB_TEST!=='1'},async()=>{
 await ensureTickets();await ensureShipping();const db=inventoryDb(),user='email_qa_'+randomUUID(),ids=Array.from({length:10},()=>randomUUID()),offer=randomUUID(),revised=randomUUID(),now=new Date(),start=new Date(now.getTime()-60000).toISOString();
 const actions=[['more_info','request_info',{}],['received','stage',{state:'received'}],['declined','decline',{}],['return_requested','inspection_decline',{}],['return_shipped','stage',{state:'return_shipped'}],['returned','stage',{state:'returned'}],['awaiting_label','accept',{}],['more_info','request_info',{}],['offer_ready','offer',{id:offer}],['revised_offer','offer',{id:revised}]] as const;
 const inserts=actions.flatMap(([state,action,data],i)=>[db`INSERT INTO ssc_trades_v3(id,user_id,state) VALUES(${ids[i]}::uuid,${user},${state})`,db`INSERT INTO ssc_trade_events(trade_id,command_id,actor,action,data,created_at) VALUES(${ids[i]}::uuid,${randomUUID()}::uuid,'qa_desk',${action},${JSON.stringify(data)}::jsonb,${i===7?'2020-01-01T00:00:00Z':now.toISOString()}::timestamptz)`]);
 const jobs=[4,5,6].flatMap(i=>{const o=randomUUID();return [db`INSERT INTO ssc_trade_offers(id,trade_id,version,data) VALUES(${o}::uuid,${ids[i]}::uuid,1,'{}')`,db`UPDATE ssc_trades_v3 SET current_offer_id=${o}::uuid,accepted_offer_id=${o}::uuid WHERE id=${ids[i]}::uuid`,db`INSERT INTO ssc_trade_shipping(id,trade_id,offer_id,direction,status,approved_at,reason_code) VALUES(${randomUUID()}::uuid,${ids[i]}::uuid,${o}::uuid,${i===6?'inbound':'return'},${i===4?'in_transit':i===5?'delivered':'pending'},now(),${i===6?'address':null})`];});
 try{await db.transaction([
  ...inserts,...jobs,
  db`INSERT INTO ssc_trade_offers(id,trade_id,version,data) VALUES(${offer}::uuid,${ids[8]}::uuid,1,'{"kind":"preliminary"}'),(${revised}::uuid,${ids[9]}::uuid,2,'{"kind":"inspection"}')`,
  ...workflowEmailQueries(start),offerEmailQuery(start,start),...workflowEmailQueries(start),offerEmailQuery(start,start),
  db.query(`DO $$ BEGIN
   IF (SELECT count(*) FROM ssc_email_outbox WHERE user_id='${user}')<>9 THEN RAISE EXCEPTION 'WRONG_NOTICE_COUNT'; END IF;
   IF EXISTS(SELECT 1 FROM ssc_email_outbox WHERE user_id='${user}' AND source->>'tradeId'='${ids[7]}') THEN RAISE EXCEPTION 'HISTORICAL_EMAIL'; END IF;
   IF (SELECT type FROM ssc_email_outbox WHERE id='trade-offer:${offer}')<>'trade_offer' THEN RAISE EXCEPTION 'INITIAL_OFFER_WRONG'; END IF;
   IF (SELECT type FROM ssc_email_outbox WHERE id='trade-offer:${revised}')<>'trade_revised_offer' THEN RAISE EXCEPTION 'REVISED_OFFER_WRONG'; END IF;
   IF (SELECT count(DISTINCT type) FROM ssc_email_outbox WHERE user_id='${user}')<>9 THEN RAISE EXCEPTION 'DUPLICATED_TYPE'; END IF;
   RAISE EXCEPTION 'EXPECTED_SAFE_ROLLBACK'; END $$`),
 ]);assert.fail('Expected rollback');}catch(e){if(!String(e).includes('EXPECTED_SAFE_ROLLBACK'))throw e;}
 assert.equal((await db`SELECT 1 FROM ssc_email_outbox WHERE user_id=${user}`).length,0);assert.equal((await db`SELECT 1 FROM ssc_trades_v3 WHERE user_id=${user}`).length,0);
});
