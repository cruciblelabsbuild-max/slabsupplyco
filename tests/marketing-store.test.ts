import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {analyticsSchema} from '../db/analytics/schema';
test('analytics migration preserves old page events and supports idempotent confirmed-payment delivery',async()=>{
 const db=new PGlite();try{
  await db.exec("CREATE TABLE ssc_usage_events(id bigserial PRIMARY KEY,session_id uuid NOT NULL,event text NOT NULL,path text NOT NULL,slug text NOT NULL DEFAULT '',bucket timestamptz NOT NULL DEFAULT date_trunc('minute',now()),created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(session_id,event,path,slug,bucket)); INSERT INTO ssc_usage_events(session_id,event,path) VALUES('c610bf1a-e19c-4a99-ae04-89ce86843501','page_view','/shop')");
  await db.exec('CREATE TABLE ssc_checkouts(session_id text,user_id text,payload jsonb)');
  await db.exec(analyticsSchema);await db.exec(analyticsSchema);
  assert.equal((await db.query('SELECT * FROM ssc_usage_events')).rows.length,1);
  await db.query("INSERT INTO ssc_meta_queue(event_id,event) VALUES('payment-one','{}') ON CONFLICT DO NOTHING");await db.query("INSERT INTO ssc_meta_queue(event_id,event) VALUES('payment-one','{}') ON CONFLICT DO NOTHING");
  assert.equal((await db.query('SELECT * FROM ssc_meta_queue')).rows.length,1);
  await db.exec("UPDATE ssc_meta_queue SET status='sending',lease_until=now()+interval '2 minutes'");
  assert.equal((await db.query("SELECT * FROM ssc_meta_queue WHERE status IN ('pending','sending') AND (lease_until IS NULL OR lease_until<now())")).rows.length,0);
  await db.exec("UPDATE ssc_meta_queue SET lease_until=now()-interval '1 second'");
  assert.equal((await db.query("SELECT * FROM ssc_meta_queue WHERE status IN ('pending','sending') AND (lease_until IS NULL OR lease_until<now())")).rows.length,1);
  await db.exec("UPDATE ssc_meta_queue SET status='sent',sent_at=now(),lease_until=NULL");
  assert.equal((await db.query("SELECT * FROM ssc_meta_queue WHERE status IN ('pending','sending')")).rows.length,0);
 }finally{await db.close();}
});
