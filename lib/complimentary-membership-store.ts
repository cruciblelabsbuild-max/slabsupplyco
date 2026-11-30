import {inventoryDb} from './inventory-db';
let ready:Promise<void>|undefined;
export function ensureComplimentaryMemberships(){
 return ready||=(async()=>{await inventoryDb()`CREATE TABLE IF NOT EXISTS ssc_complimentary_memberships(email text PRIMARY KEY CHECK(email=lower(email)),granted_at timestamptz NOT NULL DEFAULT now(),reason text NOT NULL,revoked_at timestamptz)`;await inventoryDb()`ALTER TABLE ssc_complimentary_memberships ADD COLUMN IF NOT EXISTS clerk_user_id text`;})().catch(error=>{ready=undefined;throw error;});
}
export async function complimentaryGrant(email:string){
 await ensureComplimentaryMemberships();
 return (await inventoryDb()`SELECT granted_at::text,clerk_user_id FROM ssc_complimentary_memberships WHERE email=${email} AND revoked_at IS NULL`)[0] as {granted_at:string;clerk_user_id:string|null}|undefined;
}
