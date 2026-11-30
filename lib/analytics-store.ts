import {inventoryDb,ensureInventory} from "./inventory-db";
import {analyticsSchema} from '../db/analytics/schema';
let ready:Promise<void>|undefined;
export function ensureAnalytics(){return ready||=(async()=>{await ensureInventory();const db=inventoryDb();await db.transaction(analyticsSchema.split(';').map(statement=>statement.trim()).filter(Boolean).map(statement=>db.query(statement)));})().catch(error=>{ready=undefined;throw error;});}
