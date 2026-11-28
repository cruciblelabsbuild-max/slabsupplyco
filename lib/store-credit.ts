import {inventoryDb,ensureInventory} from './inventory-db';
import {ensureTrades} from './trades/store';
import {creditSchema} from '../db/credit/schema';
let ready:Promise<void>|undefined;
export function ensureCredit(){return ready||=(async()=>{await ensureInventory();await ensureTrades();const db=inventoryDb();await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-credit-schema',0))`,...creditSchema.split('-- statement').map(s=>db.query(s))]);})().catch(e=>{ready=undefined;throw e;});}
export async function storeCreditBalance(userId:string,exceptCheckout?:string){await ensureCredit();const row=(await inventoryDb()`SELECT ssc_wallet_balance(${userId},${exceptCheckout||null}::uuid)::text AS balance`)[0];const value=Number(row.balance);if(!Number.isSafeInteger(value))throw Error('Credit balance unavailable.');return Math.max(0,value);}
export {creditPayment} from './credit-math';
export function allocateCredit<T extends {slug:string;member:number}>(cards:readonly T[],amount:number){let remaining=amount;const allocations=cards.map(c=>{const gross=Math.round(c.member*100),credit=Math.min(gross,remaining);remaining-=credit;return {...c,grossCents:gross,creditCents:credit,cashCents:gross-credit};});if(remaining!==0||amount<0)throw Error('Credit allocation exceeds order.');return allocations;}
