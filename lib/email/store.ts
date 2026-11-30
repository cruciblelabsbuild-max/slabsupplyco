import {inventoryDb} from '../inventory-db';
import type {EmailType} from './templates';
let ready:Promise<void>|undefined;
export function ensureEmail(){return ready||=(async()=>{const db=inventoryDb();await db.transaction([
 db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-email-schema',0))`,
 db`CREATE TABLE IF NOT EXISTS ssc_email_config(key text PRIMARY KEY,value text NOT NULL)`,
 db`INSERT INTO ssc_email_config(key,value) VALUES('started_at',now()::text) ON CONFLICT DO NOTHING`,
 db`INSERT INTO ssc_email_config(key,value) VALUES('workflow_v2_started_at',now()::text) ON CONFLICT DO NOTHING`,
 db`INSERT INTO ssc_email_config(key,value) VALUES('admin_member_alerts_started_at',now()::text) ON CONFLICT DO NOTHING`,
 db`CREATE TABLE IF NOT EXISTS ssc_email_outbox(id text PRIMARY KEY,type text NOT NULL,user_id text NOT NULL,source jsonb NOT NULL,status text NOT NULL DEFAULT 'pending',attempts integer NOT NULL DEFAULT 0,next_attempt_at timestamptz NOT NULL DEFAULT now(),lease_at timestamptz,first_attempt_at timestamptz,request jsonb,resend_id text UNIQUE,last_error text,created_at timestamptz NOT NULL DEFAULT now(),sent_at timestamptz)`,
 db`CREATE INDEX IF NOT EXISTS ssc_email_queue ON ssc_email_outbox(status,next_attempt_at)`,
 db`CREATE TABLE IF NOT EXISTS ssc_email_preferences(user_id text PRIMARY KEY,grails boolean NOT NULL DEFAULT false,updated_at timestamptz NOT NULL DEFAULT now())`,
 db`ALTER TABLE ssc_email_preferences ADD COLUMN IF NOT EXISTS referrals boolean NOT NULL DEFAULT true`,
 db`ALTER TABLE ssc_email_preferences ADD COLUMN IF NOT EXISTS member_deals boolean NOT NULL DEFAULT true`,
 db`CREATE TABLE IF NOT EXISTS ssc_email_delivery(event_id text PRIMARY KEY,email_id text NOT NULL,event_type text NOT NULL,occurred_at timestamptz NOT NULL,received_at timestamptz NOT NULL DEFAULT now())`,
 db`CREATE TABLE IF NOT EXISTS ssc_email_suppression(address text PRIMARY KEY,reason text NOT NULL,created_at timestamptz NOT NULL DEFAULT now())`,
 db`CREATE TABLE IF NOT EXISTS ssc_email_attempts(id bigserial PRIMARY KEY,notification_id text NOT NULL REFERENCES ssc_email_outbox(id),attempt integer NOT NULL,result text NOT NULL,created_at timestamptz NOT NULL DEFAULT now())`,
 ]);})().catch(e=>{ready=undefined;throw e;});}
export async function enqueueEmail(id:string,type:EmailType,userId:string,source:Record<string,unknown>){await ensureEmail();await inventoryDb()`INSERT INTO ssc_email_outbox(id,type,user_id,source) VALUES(${id},${type},${userId},${JSON.stringify(source)}::jsonb) ON CONFLICT(id) DO NOTHING`;}
export type EmailTopic='grails'|'referrals'|'member_deals';
export async function emailPreferences(userId:string){await ensureEmail();const row=(await inventoryDb()`SELECT grails,referrals,member_deals FROM ssc_email_preferences WHERE user_id=${userId}`)[0];return {grails:row?.grails===true,referrals:row?row.referrals===true:true,member_deals:row?row.member_deals===true:true};}
export async function emailPreference(userId:string,topic:EmailTopic='grails'){return (await emailPreferences(userId))[topic];}
export async function setEmailPreference(userId:string,enabled:boolean,topic:EmailTopic='grails'){
 await ensureEmail();await preferenceWriteQuery(userId,enabled,topic);
}
export function preferenceWriteQuery(userId:string,enabled:boolean,topic:EmailTopic){const db=inventoryDb();
 // Topic names are selected server-side; never interpolate a client-provided SQL identifier.
 if(topic==='grails')return db`INSERT INTO ssc_email_preferences(user_id,grails) VALUES(${userId},${enabled}) ON CONFLICT(user_id) DO UPDATE SET grails=excluded.grails,updated_at=now()`;
 else if(topic==='referrals')return db`INSERT INTO ssc_email_preferences(user_id,referrals) VALUES(${userId},${enabled}) ON CONFLICT(user_id) DO UPDATE SET referrals=excluded.referrals,updated_at=now()`;
 else return db`INSERT INTO ssc_email_preferences(user_id,member_deals) VALUES(${userId},${enabled}) ON CONFLICT(user_id) DO UPDATE SET member_deals=excluded.member_deals,updated_at=now()`;
}
