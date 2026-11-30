import {createHash} from 'node:crypto';
import {inventoryDb} from './inventory-db';
import {ensureEmail} from './email/store';
import {notesSchema} from '../db/notes/schema';
let ready:Promise<void>|undefined;
export function ensureSiteNotes(){return ready||=(async()=>{await ensureEmail();const db=inventoryDb();await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-notes-schema',0))`,...notesSchema.split('-- statement').map(s=>db.query(s))]);})().catch(error=>{ready=undefined;throw error;});}
export const validNoteId=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export async function saveSiteNote(input:{id:string;firstName:string;email:string;message:string;ipHash:string}){await ensureSiteNotes();await inventoryDb()`SELECT ssc_submit_site_note(${input.id}::uuid,${input.firstName},${input.email},${input.message},${input.ipHash})`;}
/** Vercel supplies forwarded IPs; do not accept a caller-supplied Cloudflare identity. */
export function noteIpHash(request:Request){const ip=(request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-forwarded-for')||'unknown').split(',')[0].trim();return createHash('sha256').update('ssc-contact:'+ip).digest('hex');}
