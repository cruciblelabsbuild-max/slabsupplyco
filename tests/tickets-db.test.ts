import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {inventoryDb} from '../lib/inventory-db';
import {ensureTickets,ticketRequestQueries,ticketDeliveryQueries} from '../lib/tickets/store';
const skip=process.env.RUN_TICKET_DB_TEST!=='1';
test('one entitlement per paid period; repeated request/delivery preserves original ticket, audit and one queued email (rolled back)',{skip},async()=>{
 await ensureTickets();const db=inventoryDb(),id=randomUUID(),duplicate=randomUUID(),renewal=randomUUID(),user='ticket_qa_'+randomUUID(),bytes=Buffer.from('%PDF-1.4\n'+randomUUID()+'\n%%EOF');
 const input={id,userId:user,name:'Disposable fixture',email:'fixture@example.invalid',period:{start:100,end:200,subscriptionId:'sub_fixture'},eventId:'2027-tampa'};
 try{await db.transaction([
  ...ticketRequestQueries(input,new Date('2026-11-28')),
  ...ticketRequestQueries({...input,id:duplicate,eventId:'2027-las-vegas'},new Date('2026-11-28')),
  ...ticketDeliveryQueries(id,'admin_fixture',bytes),...ticketDeliveryQueries(id,'admin_fixture',bytes),
  ...ticketRequestQueries({...input,id:renewal,period:{...input.period,start:200,end:300}},new Date('2026-11-28')),
  db.query(`DO $$ BEGIN
   IF (SELECT count(*) FROM ssc_member_tickets WHERE user_id='${user}')<>2 THEN RAISE EXCEPTION 'ENTITLEMENT_DUPLICATED'; END IF;
   IF (SELECT event_id FROM ssc_member_tickets WHERE id='${id}')<>'2027-tampa' THEN RAISE EXCEPTION 'REQUEST_CHANGED'; END IF;
   IF EXISTS(SELECT 1 FROM ssc_member_tickets WHERE id='${duplicate}') THEN RAISE EXCEPTION 'DUPLICATE_REQUEST'; END IF;
   IF (SELECT count(*) FROM ssc_ticket_events WHERE ticket_id='${id}')<>2 THEN RAISE EXCEPTION 'DUPLICATE_AUDIT'; END IF;
   IF (SELECT count(*) FROM ssc_email_outbox WHERE id='member-ticket:${id}')<>1 THEN RAISE EXCEPTION 'EMAIL_NOT_ONCE'; END IF;
   IF (SELECT file_data FROM ssc_member_tickets WHERE id='${id}') IS NULL THEN RAISE EXCEPTION 'PDF_NOT_STORED'; END IF;
   IF EXISTS(SELECT 1 FROM ssc_member_tickets WHERE id='${id}' AND user_id='other_member') THEN RAISE EXCEPTION 'OWNERSHIP_FAILURE'; END IF;
   IF EXISTS(SELECT 1 FROM ssc_member_tickets WHERE id='${renewal}' AND delivered_at IS NOT NULL) THEN RAISE EXCEPTION 'RENEWAL_ALREADY_USED'; END IF;
   RAISE EXCEPTION 'EXPECTED_SAFE_ROLLBACK'; END $$`),
 ]);assert.fail('Expected rollback');}catch(e){if(!String(e).includes('EXPECTED_SAFE_ROLLBACK'))throw e;}
 assert.equal((await db`SELECT 1 FROM ssc_member_tickets WHERE user_id=${user}`).length,0);
 assert.equal((await db`SELECT 1 FROM ssc_email_outbox WHERE id=${'member-ticket:'+id}`).length,0);
});
test('the same uploaded ticket cannot be issued to two memberships (rolled back)',{skip},async()=>{
 await ensureTickets();const db=inventoryDb(),a=randomUUID(),b=randomUUID(),bytes=Buffer.from('%PDF-1.4\n'+randomUUID()+'\n%%EOF');
 const input={id:a,userId:'ticket_qa_'+a,name:'Fixture',email:'fixture@example.invalid',period:{start:100,end:200,subscriptionId:'sub_fixture'},eventId:'2027-tampa'};
 await assert.rejects(db.transaction([...ticketRequestQueries(input,new Date('2026-11-28')),...ticketRequestQueries({...input,id:b,userId:'ticket_qa_'+b},new Date('2026-11-28')),...ticketDeliveryQueries(a,'admin_fixture',bytes),...ticketDeliveryQueries(b,'admin_fixture',bytes)]),/unique constraint/);
 assert.equal((await db`SELECT 1 FROM ssc_member_tickets WHERE id IN (${a}::uuid,${b}::uuid)`).length,0);
});
