import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ticketEvents,availableTicketEvents,ticketDueOn,ticketPeriod,validateTicketPdf,maxTicketBytes} from '../lib/tickets/events';
import {buildEmailContent,emailContentDependencies as defaults} from '../lib/email/content';
test('event choices are unique, chronological and exclude past events in New York',()=>{
 assert.equal(ticketEvents.length,23);assert.equal(new Set(ticketEvents.map(e=>e.id)).size,23);
 assert.deepEqual(ticketEvents.map(e=>e.date),ticketEvents.map(e=>e.date).sort());
 assert.ok(availableTicketEvents(new Date('2027-01-10T03:00:00Z')).some(e=>e.id==='2027-tampa'));
 assert.ok(!availableTicketEvents(new Date('2027-01-10T06:00:00Z')).some(e=>e.id==='2027-tampa'));
 assert.equal(availableTicketEvents(new Date('2028-01-01')).length,0);
});
test('two-business-day due date skips weekends and respects the local request date',()=>{
 assert.equal(ticketDueOn(new Date('2026-11-27T19:00Z')),'2026-12-01');
 assert.equal(ticketDueOn(new Date('2026-11-28T19:00Z')),'2026-12-01');
 assert.equal(ticketDueOn(new Date('2026-11-28T03:00Z')),'2026-12-01');
 assert.equal(ticketDueOn(new Date('2026-11-30T19:00Z')),'2026-12-02');
});
test('ticket entitlement uses actual current paid annual period, rejecting missing or expired periods',()=>{
 const m={state:'active-test',subscriptionId:'sub_one',periodStart:100,periodEnd:200};
 assert.deepEqual(ticketPeriod(m,150000),{start:100,end:200,subscriptionId:'sub_one'});
 for(const bad of [{...m,state:'none'},{...m,subscriptionId:undefined},{...m,periodStart:null},{...m,periodStart:200},{...m,periodEnd:NaN}])assert.throws(()=>ticketPeriod(bad,150000));
 assert.throws(()=>ticketPeriod(m,200000));assert.throws(()=>ticketPeriod(m,99000));
 assert.equal(ticketPeriod({...m,periodStart:200,periodEnd:300},250000).start,200);
});
test('ticket upload accepts ordinary PDF only and rejects oversized or active content',()=>{
 const pdf=Buffer.from('%PDF-1.4\n1 0 obj<</Type /Catalog>>endobj\n%%EOF');
 assert.doesNotThrow(()=>validateTicketPdf('Ticket.PDF',pdf));
 assert.throws(()=>validateTicketPdf('ticket.html',pdf));assert.throws(()=>validateTicketPdf('ticket.pdf',Buffer.from('not a PDF')));
 assert.throws(()=>validateTicketPdf('ticket.pdf',Buffer.alloc(maxTicketBytes+1)));
 for(const feature of ['JavaScript','JS','OpenAction','Launch','EmbeddedFile','XFA','RichMedia','Encrypt'])assert.throws(()=>validateTicketPdf('ticket.pdf',Buffer.from(`%PDF-1.4\n/${feature} x\n%%EOF`)));
});
test('ticket email requires an owned delivered record and attaches its PDF to verified member email',async()=>{
 const user=async()=>({firstName:'Alex',primaryEmailAddressId:'mail',emailAddresses:[{id:'mail',emailAddress:'member@example.com',verification:{status:'verified'}}]});
 const db=()=>async(strings:TemplateStringsArray,...values:unknown[])=>{
  const sql=strings.join('?');assert.ok(sql.includes('user_id=')&&sql.includes('delivered_at IS NOT NULL'));
  return values[0]==='owned'&&values[1]==='user_one'?[{event_label:'Tampa',content:'JVBERi0xLjQ='}]:[];
 };
 const deps={...defaults,user,db} as unknown as typeof defaults;
 const result=await buildEmailContent('member_ticket_ready','user_one',{ticketId:'owned'},deps);
 assert.equal(result.to,'member@example.com');assert.equal(result.attachments?.[0].content,'JVBERi0xLjQ=');assert.ok(result.data.ctaUrl.endsWith('/account/profile#membership'));
 await assert.rejects(buildEmailContent('member_ticket_ready','other_user',{ticketId:'owned'},deps));
 await assert.rejects(buildEmailContent('member_ticket_ready','user_one',{ticketId:'missing'},deps));
 const unverified={...deps,user:async()=>({emailAddresses:[]})} as unknown as typeof defaults;
 await assert.rejects(buildEmailContent('member_ticket_ready','user_one',{ticketId:'owned'},unverified));
});
