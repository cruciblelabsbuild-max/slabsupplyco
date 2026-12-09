import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {analyticsSchema} from '../db/analytics/schema';
import {recordSignedInVisit,recordSignedInVisitSql} from '../lib/signed-in-visits';

const visit='10000000-0000-4000-8000-000000000001';
type Observation={session_id:string;user_id:string;first_authenticated_at:Date;last_authenticated_at:Date;last_sign_in_at:Date|null};

async function setup(){
 const db=new PGlite();
 await db.exec('CREATE TABLE ssc_checkouts(session_id text,user_id text,payload jsonb)');
 await db.exec(analyticsSchema);
 await db.exec(analyticsSchema);
 await db.query(`INSERT INTO ssc_visit_sessions(id,source,landing,device,last_path) VALUES($1,'direct','/','mobile','/')`,[visit]);
 return db;
}

test('verified accounts sharing a visit remain separate; authenticated activity is not a sign-in',async()=>{
 const db=await setup();try{
  await recordSignedInVisit(db,visit,'user_first','page_view');
  await recordSignedInVisit(db,visit,'user_second','heartbeat');
  const rows=(await db.query<Observation>('SELECT * FROM ssc_signed_in_visits ORDER BY user_id')).rows;
  assert.deepEqual(rows.map(row=>row.user_id),['user_first','user_second']);
  for(const row of rows){assert.equal(row.session_id,visit);assert.equal(row.last_sign_in_at,null);assert.equal(row.first_authenticated_at.getTime(),row.last_authenticated_at.getTime());}
 }finally{await db.close();}
});

test('sign-in updates its own timestamp, preserves first observation, and later activity preserves the sign-in',async()=>{
 const db=await setup();try{
  const before=new Date('2026-01-01T00:00:00Z');
  await db.query(`INSERT INTO ssc_signed_in_visits(session_id,user_id,first_authenticated_at,last_authenticated_at,last_sign_in_at) VALUES($1,'user_first',$2,$2,$2)`,[visit,before]);
  await recordSignedInVisit(db,visit,'user_first','auth_complete');
  const signedIn=(await db.query<Observation>('SELECT * FROM ssc_signed_in_visits')).rows[0];
  assert.equal(signedIn.first_authenticated_at.getTime(),before.getTime());
  assert.ok(signedIn.last_sign_in_at!.getTime()>before.getTime());
  assert.equal(signedIn.last_authenticated_at.getTime(),signedIn.last_sign_in_at!.getTime());
  await db.query(`UPDATE ssc_signed_in_visits SET last_authenticated_at=$1`,[before]);
  await recordSignedInVisit(db,visit,'user_first','heartbeat');
  const active=(await db.query<Observation>('SELECT * FROM ssc_signed_in_visits')).rows[0];
  assert.equal(active.first_authenticated_at.getTime(),before.getTime());
  assert.equal(active.last_sign_in_at!.getTime(),signedIn.last_sign_in_at!.getTime());
  assert.ok(active.last_authenticated_at.getTime()>=signedIn.last_authenticated_at.getTime());
  assert.equal((await db.query('SELECT * FROM ssc_signed_in_visits')).rows.length,1);
 }finally{await db.close();}
});

test('new sign-ins record all three times and a missing verified account creates no observation',async()=>{
 const db=await setup();try{
  for(const userId of [null,undefined,''])await recordSignedInVisit(db,visit,userId,'auth_complete');
  assert.equal((await db.query('SELECT * FROM ssc_signed_in_visits')).rows.length,0);
  await recordSignedInVisit(db,visit,'user_new','auth_complete');
  const row=(await db.query<Observation>('SELECT * FROM ssc_signed_in_visits')).rows[0];
  assert.equal(row.first_authenticated_at.getTime(),row.last_authenticated_at.getTime());
  assert.equal(row.first_authenticated_at.getTime(),row.last_sign_in_at!.getTime());
 }finally{await db.close();}
});

test('recorder uses the production SQL with bound visit and account IDs',async()=>{
 const calls:{sql:string;params:unknown[]}[]=[];
 const db={query:async(sql:string,params:unknown[])=>{calls.push({sql,params});}};
 const account="user_'; DROP TABLE ssc_visit_sessions; --";
 await recordSignedInVisit(db,visit,account,'page_view');
 await recordSignedInVisit(db,visit,account,'auth_complete');
 assert.deepEqual(calls,[{sql:recordSignedInVisitSql,params:[visit,account,false]},{sql:recordSignedInVisitSql,params:[visit,account,true]}]);
 assert.ok(!recordSignedInVisitSql.includes(account));
});
