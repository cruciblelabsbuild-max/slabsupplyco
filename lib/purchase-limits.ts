import {purchaseLimitsSchema} from '../db/inventory/purchase-limits';
import {inventoryDb} from './inventory-db';
import {ensureCredit} from './store-credit';
import {ensureCatalog} from './inventory-catalog';
import {ensureGrails} from './grail-data';
let ready:Promise<void>|undefined;
export function ensurePurchaseLimits(){return ready||=(async()=>{
 await ensureCredit();await ensureCatalog();await ensureGrails();const db=inventoryDb();
 await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-purchase-limits-schema',0))`,...purchaseLimitsSchema.split('-- statement').map(s=>db.query(s))]);
})().catch(error=>{ready=undefined;throw error;});}
export async function purchaseLimits(){await ensurePurchaseLimits();const [row]=await inventoryDb()`SELECT deal_cards FROM ssc_purchase_limit_settings WHERE singleton`;return {dealCards:Number(row.deal_cards)};}
export function validDealLimit(value:unknown):value is number{return Number.isInteger(value)&&Number(value)>=1&&Number(value)<=100;}
export async function savePurchaseLimits(value:unknown,actor:string){
 if(!validDealLimit(value))throw Error('Choose a whole number from 1 to 100.');await ensurePurchaseLimits();const db=inventoryDb();
 await db.transaction([db`SELECT singleton FROM ssc_purchase_limit_settings WHERE singleton FOR UPDATE`,db`INSERT INTO ssc_purchase_limit_changes(actor_id,previous_limit,new_limit) SELECT ${actor},deal_cards,${value} FROM ssc_purchase_limit_settings WHERE singleton`,db`UPDATE ssc_purchase_limit_settings SET deal_cards=${value} WHERE singleton`]);
 return {dealCards:value};
}
