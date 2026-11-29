import {z} from 'zod';
import {inventoryDb} from './inventory-db';
import {ensureInventoryAdjustments} from './inventory-adjustments';
import {listingRemovalSchema} from '../db/inventory/listing-removal';
export const listingRemovalInput=z.object({requestId:z.uuid(),productSlug:z.string().min(1).max(140).regex(/^[a-z0-9-]+$/),action:z.enum(['archive','unarchive'])});
let ready:Promise<void>|undefined;
export function ensureListingRemoval(){return ready||=(async()=>{await ensureInventoryAdjustments();const db=inventoryDb();await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-listing-removal-schema',0))`,...listingRemovalSchema.split('-- statement').map(sql=>db.query(sql))]);})().catch(error=>{ready=undefined;throw error;});}
export function listingRemovalQuery(input:z.infer<typeof listingRemovalInput>,actor:string){return inventoryDb()`SELECT ssc_remove_listing(${input.requestId}::uuid,${input.productSlug},${actor},${input.action}) AS result`;}
export async function removeListing(input:z.infer<typeof listingRemovalInput>,actor:string){await ensureListingRemoval();return (await listingRemovalQuery(input,actor))[0].result;}
