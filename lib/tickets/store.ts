import {randomUUID,createHash} from 'node:crypto';
import {inventoryDb} from '../inventory-db';
import {ensureEmail} from '../email/store';
import {availableTicketEvents,ticketDueOn,validateTicketPdf,TicketError} from './events';
export const ticketSchema=`CREATE TABLE IF NOT EXISTS ssc_member_tickets(
 id uuid PRIMARY KEY,user_id text NOT NULL,subscription_id text NOT NULL,period_start bigint NOT NULL,period_end bigint NOT NULL,
 holder_name text NOT NULL,holder_email text NOT NULL,event_id text NOT NULL,event_label text NOT NULL,event_date date NOT NULL,due_on date NOT NULL,
 requested_at timestamptz NOT NULL DEFAULT now(),delivered_at timestamptz,uploaded_by text,file_sha text UNIQUE,file_data bytea,
 UNIQUE(user_id,period_start),CHECK(period_end>period_start),CHECK((delivered_at IS NULL AND file_data IS NULL) OR (delivered_at IS NOT NULL AND file_data IS NOT NULL))
);
-- statement
CREATE TABLE IF NOT EXISTS ssc_ticket_events(id bigserial PRIMARY KEY,ticket_id uuid NOT NULL REFERENCES ssc_member_tickets(id),actor text NOT NULL,action text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());`;
let ready:Promise<void>|undefined;
export function ensureTickets(){return ready||=(async()=>{await ensureEmail();const db=inventoryDb();await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-ticket-schema',0))`,...ticketSchema.split('-- statement').map(s=>db.query(s))]);})().catch(e=>{ready=undefined;throw e;});}
export type MemberTicket={id:string;userId:string;periodStart:number;periodEnd:number;holderName:string;holderEmail:string;eventLabel:string;requestedAt:string;dueOn:string;deliveredAt:string|null;emailStatus:string|null};
const columns=`t.id,t.user_id AS "userId",t.period_start::float8 AS "periodStart",t.period_end::float8 AS "periodEnd",t.holder_name AS "holderName",t.holder_email AS "holderEmail",t.event_label AS "eventLabel",t.requested_at::text AS "requestedAt",t.due_on::text AS "dueOn",t.delivered_at::text AS "deliveredAt",e.status AS "emailStatus"`;
export async function listTickets(userId?:string){await ensureTickets();return await inventoryDb().query(`SELECT ${columns} FROM ssc_member_tickets t LEFT JOIN ssc_email_outbox e ON e.id='member-ticket:'||t.id::text ${userId?'WHERE t.user_id=$1':''} ORDER BY t.delivered_at NULLS FIRST,t.requested_at DESC LIMIT 200`,userId?[userId]:[]) as MemberTicket[];}
export function ticketRequestQueries(input:{id:string;userId:string;name:string;email:string;period:{start:number;end:number;subscriptionId:string};eventId:string},now=new Date(),db=inventoryDb()){
 const event=availableTicketEvents(now).find(e=>e.id===input.eventId);if(!event)throw new TicketError('Choose an upcoming 2027 Collect-A-Con event.');
 if(!input.name.trim()||!input.email)throw new TicketError('Add your name and a verified email in sign-in & security before requesting a ticket.');
 const p=input.period;
 return [db`SELECT pg_advisory_xact_lock(hashtextextended(${'ssc-ticket:'+input.userId},0))`,db`INSERT INTO ssc_member_tickets(id,user_id,subscription_id,period_start,period_end,holder_name,holder_email,event_id,event_label,event_date,due_on) SELECT ${input.id}::uuid,${input.userId},${p.subscriptionId},${p.start},${p.end},${input.name.trim()},${input.email},${event.id},${event.label},${event.date}::date,${ticketDueOn(now)}::date WHERE NOT EXISTS(SELECT 1 FROM ssc_member_tickets WHERE user_id=${input.userId} AND period_start<${p.end} AND period_end>${p.start}) ON CONFLICT(user_id,period_start) DO NOTHING`,db`INSERT INTO ssc_ticket_events(ticket_id,actor,action) SELECT ${input.id}::uuid,${input.userId},'requested' WHERE EXISTS(SELECT 1 FROM ssc_member_tickets WHERE id=${input.id}::uuid)`,db`INSERT INTO ssc_email_outbox(id,type,user_id,source) SELECT 'member-ticket-request:'||id::text,'member_ticket_requested',user_id,jsonb_build_object('ticketId',id::text) FROM ssc_member_tickets WHERE id=${input.id}::uuid ON CONFLICT(id) DO NOTHING`];
}
export async function requestTicket(input:Omit<Parameters<typeof ticketRequestQueries>[0],'id'>){await ensureTickets();await inventoryDb().transaction(ticketRequestQueries({...input,id:randomUUID()}));const ticket=(await listTickets(input.userId)).find(t=>t.periodStart<input.period.end&&t.periodEnd>input.period.start);if(!ticket)throw new TicketError('Your ticket could not be requested. Please try again.');return ticket;}
export function ticketDeliveryQueries(id:string,actor:string,bytes:Uint8Array){const db=inventoryDb(),hash=createHash('sha256').update(bytes).digest('hex');return [
 db`UPDATE ssc_member_tickets SET file_data=decode(${Buffer.from(bytes).toString('base64')},'base64'),file_sha=${hash},uploaded_by=${actor},delivered_at=now() WHERE id=${id}::uuid AND delivered_at IS NULL RETURNING id`,
 db`INSERT INTO ssc_ticket_events(ticket_id,actor,action) SELECT id,${actor},'delivered' FROM ssc_member_tickets WHERE id=${id}::uuid AND file_sha=${hash} AND NOT EXISTS(SELECT 1 FROM ssc_ticket_events WHERE ticket_id=${id}::uuid AND action='delivered')`,
 db`INSERT INTO ssc_email_outbox(id,type,user_id,source) SELECT 'member-ticket:'||id::text,'member_ticket_ready',user_id,jsonb_build_object('ticketId',id::text) FROM ssc_member_tickets WHERE id=${id}::uuid AND file_sha=${hash} ON CONFLICT(id) DO NOTHING`,
 ];}
export async function deliverTicket(id:string,actor:string,name:string,bytes:Uint8Array){validateTicketPdf(name,bytes);await ensureTickets();let rows;try{rows=await inventoryDb().transaction(ticketDeliveryQueries(id,actor,bytes));}catch(error){if((error as {code?:string}).code==='23505')throw new TicketError('This ticket PDF has already been issued. Upload the ticket for this membership holder.');throw error;}if(!rows[0].length)throw new TicketError('This request has already been delivered. Another ticket cannot be issued.');}
export async function ticketDocument(id:string,userId?:string){await ensureTickets();const db=inventoryDb();return (await db`SELECT holder_name,event_label,encode(file_data,'base64') AS content FROM ssc_member_tickets WHERE id=${id}::uuid AND (${userId??null}::text IS NULL OR user_id=${userId??null}) AND delivered_at IS NOT NULL`)[0];}
