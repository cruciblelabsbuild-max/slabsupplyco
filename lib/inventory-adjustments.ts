import {z} from 'zod';
import {ensureCatalog} from './inventory-catalog';
import {inventoryDb} from './inventory-db';
import {adjustmentSchema} from '../db/inventory/adjustments';
export const stockAdjustmentInput=z.object({requestId:z.uuid(),productSlug:z.string().min(1).max(140).regex(/^[a-z0-9-]+$/),action:z.enum(['withdraw','restore']),quantity:z.number().int().min(1).max(100),reason:z.string().trim().max(500).default('')});
export type StockAdjustment=z.infer<typeof stockAdjustmentInput>;
let ready:Promise<void>|undefined;
export function ensureInventoryAdjustments(){return ready||=(async()=>{await ensureCatalog();const db=inventoryDb();await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-stock-adjustment-schema',0))`,...adjustmentSchema.split('-- statement').map(sql=>db.query(sql))]);})().catch(e=>{ready=undefined;throw e;});}
export function adjustmentQuery(input:StockAdjustment,actorId:string){return inventoryDb()`SELECT ssc_adjust_inventory(${input.requestId}::uuid,${actorId},${input.productSlug},${input.action},${input.quantity},${input.reason}) AS adjustment`;}
export async function adjustInventory(input:StockAdjustment,actorId:string){await ensureInventoryAdjustments();const rows=await adjustmentQuery(stockAdjustmentInput.parse(input),actorId);return rows[0].adjustment as {quantity:number;action:'withdraw'|'restore'};}
