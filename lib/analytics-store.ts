import {inventoryDb,ensureInventory} from "./inventory-db";
let ready:Promise<void>|undefined;
export function ensureAnalytics(){return ready||=(async()=>{await ensureInventory();const db=inventoryDb();await db.transaction([
 db`CREATE TABLE IF NOT EXISTS ssc_usage_events(id bigserial PRIMARY KEY,session_id uuid NOT NULL,event text NOT NULL,path text NOT NULL,slug text NOT NULL DEFAULT '',bucket timestamptz NOT NULL DEFAULT date_trunc('minute',now()),created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(session_id,event,path,slug,bucket))`,
 db`CREATE INDEX IF NOT EXISTS ssc_usage_time ON ssc_usage_events(created_at)`,
 ]);})().catch(error=>{ready=undefined;throw error;});}
