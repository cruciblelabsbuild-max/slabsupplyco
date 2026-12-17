import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {ticketSchema,ticketRequestQueries} from '../lib/tickets/store';
import {inventoryDb} from '../lib/inventory-db';
test('generated ticket requests cannot grant another ticket for an overlapping rejoined membership year',async()=>{
 const db=new PGlite();
 try{
  for(const sql of ticketSchema.split('-- statement'))await db.exec(sql);
  await db.exec('CREATE TABLE ssc_email_outbox(id text PRIMARY KEY,type text,user_id text,source jsonb)');
  const capture=((strings:TemplateStringsArray,...values:unknown[])=>({sql:strings.reduce((text,part,index)=>text+(index?'$'+index:'')+part,''),values})) as unknown as ReturnType<typeof inventoryDb>;
  const input={id:'11111111-1111-4111-8111-111111111111',userId:'user_member',name:'Collector',email:'collector@example.invalid',period:{start:100,end:200,subscriptionId:'sub_monthly'},eventId:'2027-tampa'};
  async function request(value:typeof input){const queries=ticketRequestQueries(value,new Date('2026-12-17T12:00:00Z'),capture) as unknown as {sql:string;values:unknown[]}[];await db.transaction(async tx=>{for(const query of queries){if(query.sql.includes('pg_advisory_xact_lock'))continue;await tx.query(query.sql,query.values);}});}
  await request(input);
  await request({...input,id:'22222222-2222-4222-8222-222222222222',period:{...input.period,start:150,end:250,subscriptionId:'sub_rejoined'}});
  await request({...input,id:'33333333-3333-4333-8333-333333333333',period:{...input.period,start:200,end:300,subscriptionId:'sub_renewed'}});
  const rows=(await db.query<{id:string;period_start:number}>('SELECT id,period_start::int FROM ssc_member_tickets ORDER BY period_start')).rows;
  assert.deepEqual(rows,[{id:input.id,period_start:100},{id:'33333333-3333-4333-8333-333333333333',period_start:200}]);
  assert.equal((await db.query<{count:number}>('SELECT count(*)::int AS count FROM ssc_ticket_events')).rows[0].count,2);
  assert.equal((await db.query<{count:number}>('SELECT count(*)::int AS count FROM ssc_email_outbox')).rows[0].count,2);
  await request({...input,id:'44444444-4444-4444-8444-444444444444',userId:'user_other'});
  assert.equal((await db.query<{count:number}>('SELECT count(*)::int AS count FROM ssc_member_tickets')).rows[0].count,3,'another member retains their own ticket year');
 }finally{await db.close();}
});
