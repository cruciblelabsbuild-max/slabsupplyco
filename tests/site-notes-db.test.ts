import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {notesSchema} from '../db/notes/schema';
async function fixture(){const db=new PGlite();await db.exec('CREATE TABLE ssc_email_outbox(id text PRIMARY KEY,type text,user_id text,source jsonb)');await db.exec(notesSchema);return db;}
async function submit(db:PGlite,id=randomUUID(),email='collector@example.com',ip='ip-one',message='A question about collecting.'){await db.query('SELECT ssc_submit_site_note($1,$2,$3,$4,$5)',[id,'Jamie',email,message,ip]);return id;}
test('contact submissions and both email notifications commit once, with safe retry identity',async()=>{
 const db=await fixture();try{const id=await submit(db);await submit(db,id);
 assert.equal((await db.query<{count:number}>('SELECT count(*)::int AS count FROM ssc_site_notes')).rows[0].count,1);
 assert.deepEqual((await db.query<{type:string}>('SELECT type FROM ssc_email_outbox ORDER BY type')).rows.map(r=>r.type),['contact_received','contact_team']);
 await assert.rejects(submit(db,id,'other@example.com'),/NOTE_REQUEST_CHANGED/);
 await assert.rejects(submit(db,id,undefined,undefined,'A different note.'),/NOTE_REQUEST_CHANGED/);
 }finally{await db.close();}
});
test('IP and recipient throttles remain effective across different request IDs; a 24-hour-old note leaves the window',async()=>{
 const db=await fixture();try{
 for(let i=0;i<5;i++)await submit(db,undefined,'collector@example.com','ip-'+i);
 await assert.rejects(submit(db,undefined,'collector@example.com','new-ip'),/NOTE_RATE_LIMIT/);
 for(let i=0;i<5;i++)await submit(db,undefined,'other'+i+'@example.com','shared-ip');
 await assert.rejects(submit(db,undefined,'another@example.com','shared-ip'),/NOTE_RATE_LIMIT/);
 await db.exec("UPDATE ssc_site_notes SET created_at=now()-interval '24 hours' WHERE email='collector@example.com'");
 await submit(db,undefined,'collector@example.com','new-ip');
 }finally{await db.close();}
});
test('an email-queue failure rolls back the note rather than acknowledging an unqueued message',async()=>{
 const db=await fixture();try{await db.exec("ALTER TABLE ssc_email_outbox ADD CHECK(type<>'contact_team')");await assert.rejects(submit(db));
 assert.equal((await db.query<{count:number}>('SELECT count(*)::int AS count FROM ssc_site_notes')).rows[0].count,0);
 assert.equal((await db.query<{count:number}>('SELECT count(*)::int AS count FROM ssc_email_outbox')).rows[0].count,0);
 }finally{await db.close();}
});
