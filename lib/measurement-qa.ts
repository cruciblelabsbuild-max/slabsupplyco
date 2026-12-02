import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {inventoryDb} from './inventory-db';
import {ensureAnalytics} from './analytics-store';
export const measurementQaCookie='ssc_measurement_qa';
export const measurementQaFlag='ssc_measurement_test';
export const tokenHash=(token:string)=>createHash('sha256').update(token).digest('hex');
export async function measurementQa(request:Request){
 const token=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(measurementQaCookie+'='))?.slice(measurementQaCookie.length+1);
 if(!token||!/^[a-f0-9]{64}$/.test(token))return null;
 await ensureAnalytics();const rows=await inventoryDb()`SELECT id::text,meta_test_code FROM ssc_measurement_qa_runs WHERE token_hash=${tokenHash(token)} AND expires_at>now() AND started_at IS NOT NULL`;
 return rows[0]?{id:String(rows[0].id),testCode:String(rows[0].meta_test_code)}:null;
}
export async function createMeasurementQa(actor:string,testCode:string){
 if(!actor||!/^TEST[A-Z0-9]{3,30}$/.test(testCode))throw Error('Enter the Meta Test events code.');
 await ensureAnalytics();const id=randomUUID(),token=randomBytes(32).toString('hex');
 await inventoryDb()`INSERT INTO ssc_measurement_qa_runs(id,token_hash,meta_test_code,created_by,expires_at) VALUES(${id}::uuid,${tokenHash(token)},${testCode},${actor},now()+interval '2 hours')`;
 return {id,token};
}
