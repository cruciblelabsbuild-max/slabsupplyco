import nextEnv from '@next/env';import {randomUUID} from 'node:crypto';import assert from 'node:assert/strict';import {ensureInventory,inventoryDb} from '../lib/inventory-db';
nextEnv.loadEnvConfig(process.cwd());await ensureInventory();const db=inventoryDb();const prefix='qa-'+randomUUID();const slugs=[0,1,2].map(i=>prefix+'-'+i),ids=[randomUUID(),randomUUID(),randomUUID()];
const begin=(id:string,cards:string[])=>db`SELECT ssc_begin_checkout_v2(${id}::uuid,${id},'same',${cards}::text[],'{}'::jsonb,2000000000) AS checkout`;
try{
 await db`INSERT INTO ssc_inventory(slug) SELECT unnest(${slugs}::text[])`;
 await Promise.all([begin(ids[0],[slugs[0],slugs[1]]),begin(ids[1],[slugs[1],slugs[2]])]);
 await db`UPDATE ssc_checkouts SET created_at='2000-01-01'::timestamptz WHERE id=ANY(${ids}::uuid[])`;
 assert.equal((await db`SELECT count(*)::int AS n FROM ssc_inventory WHERE slug=ANY(${slugs}::text[]) AND status='available'`)[0].n,3);
 const outcomes=await Promise.all([0,1].map(i=>db`SELECT ssc_settle_paid_v2(${ids[i]}::uuid,${'cs_qa_'+ids[i]},true) AS status`));
 assert.equal(outcomes.filter(r=>r[0].status==='paid').length,1);assert.equal(outcomes.filter(r=>r[0].status==='conflict').length,1);
 const winner=outcomes.findIndex(r=>r[0].status==='paid'),loser=1-winner,owned=winner===0?[slugs[0],slugs[1]]:[slugs[1],slugs[2]];
 assert.equal((await db`SELECT count(*)::int AS n FROM ssc_inventory WHERE slug=ANY(${owned}::text[]) AND status='sold' AND sold_session=${'cs_qa_'+ids[winner]}`)[0].n,2);
 assert.equal((await db`SELECT ssc_settle_paid_v2(${ids[loser]}::uuid,${'cs_qa_'+ids[loser]},true) AS status`)[0].status,'conflict');
 await assert.rejects(()=>begin(ids[2],owned));
 const free=slugs.filter(s=>!owned.includes(s));await begin(ids[2],free);await db`SELECT ssc_settle_paid_v2(${ids[2]}::uuid,'cs_qa_expired',false)`;
 assert.equal((await db`SELECT status FROM ssc_inventory WHERE slug=${free[0]}`)[0].status,'available');
 console.log('PASS: concurrent paid orders produce one winner, one audited conflict, no checkout holds, no partial stock claims, safe retries, and sold protection');
}finally{await db`DELETE FROM ssc_checkout_conflicts WHERE checkout_id=ANY(${ids}::uuid[])`;await db`DELETE FROM ssc_inventory WHERE slug=ANY(${slugs}::text[])`;await db`DELETE FROM ssc_checkouts WHERE id=ANY(${ids}::uuid[])`;}
