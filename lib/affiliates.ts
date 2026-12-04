import {randomUUID} from 'node:crypto';
import {inventoryDb} from './inventory-db';
import {ensureCredit} from './store-credit';
import {affiliateSchema} from '../db/affiliates/schema';
import {affiliateMutation,type AffiliateMutation} from './affiliate-input';
let ready:Promise<void>|undefined;
export function ensureAffiliates(){return ready||=(async()=>{await ensureCredit();const db=inventoryDb();await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-affiliate-schema',0))`,...affiliateSchema.split('-- statement').map(s=>db.query(s))]);})().catch(e=>{ready=undefined;throw e;});}
export type AffiliateData={partners:{id:string;name:string;email:string;commission_cents:number;earned:number;reversed:number;paid:number;balance:number;conversions:number}[];codes:{code:string;affiliate_id:string;label:string;discount_cents:number;active:boolean;conversions:number}[];commissions:{invoice_id:string;affiliate_id:string;code:string;amount_cents:number;created_at:string;reversed_at:string|null}[];payments:{id:string;affiliate_id:string;amount_cents:number;reference:string;paid_on:string}[]};
export async function affiliateData():Promise<AffiliateData>{
 await ensureAffiliates();const db=inventoryDb();const [partners,codes,commissions,payments]=await Promise.all([
 db`SELECT a.*,coalesce(c.earned,0)::int AS earned,coalesce(c.reversed,0)::int AS reversed,coalesce(p.paid,0)::int AS paid,(coalesce(c.earned,0)-coalesce(c.reversed,0)-coalesce(p.paid,0))::int AS balance,coalesce(c.conversions,0)::int AS conversions FROM ssc_affiliates a LEFT JOIN (SELECT affiliate_id,sum(amount_cents) AS earned,sum(amount_cents) FILTER(WHERE reversed_at IS NOT NULL) AS reversed,count(*) FILTER(WHERE reversed_at IS NULL) AS conversions FROM ssc_affiliate_commissions GROUP BY affiliate_id)c ON c.affiliate_id=a.id LEFT JOIN (SELECT affiliate_id,sum(amount_cents) AS paid FROM ssc_affiliate_payments GROUP BY affiliate_id)p ON p.affiliate_id=a.id ORDER BY a.name,a.id`,
 db`SELECT c.*,count(r.invitee_id) FILTER(WHERE r.reversed_at IS NULL)::int AS conversions FROM ssc_affiliate_codes c LEFT JOIN ssc_affiliate_commissions r ON r.code=c.code GROUP BY c.code ORDER BY c.created_at DESC`,
 db`SELECT invoice_id,affiliate_id,code,amount_cents,created_at::text,reversed_at::text FROM ssc_affiliate_commissions ORDER BY created_at DESC LIMIT 200`,
 db`SELECT id,affiliate_id,amount_cents,reference,paid_on::text FROM ssc_affiliate_payments ORDER BY created_at DESC LIMIT 200`,
 ]);return {partners,codes,commissions,payments} as AffiliateData;
}
export function affiliatePaymentQueries(input:Extract<AffiliateMutation,{action:'payment'}>,actor:string){const db=inventoryDb();return [
 db`SELECT pg_advisory_xact_lock(hashtextextended(${'affiliate-payment:'+input.id},0))`,
 db`INSERT INTO ssc_affiliate_payments(id,affiliate_id,amount_cents,reference,paid_on,recorded_by) SELECT ${input.requestId}::uuid,${input.id}::uuid,${input.amountCents},${input.reference},${input.paidOn}::date,${actor} WHERE EXISTS(SELECT 1 FROM ssc_affiliates WHERE id=${input.id}::uuid) AND ${input.amountCents}<=(SELECT coalesce(sum(amount_cents),0) FROM ssc_affiliate_commissions WHERE affiliate_id=${input.id}::uuid AND reversed_at IS NULL)-(SELECT coalesce(sum(amount_cents),0) FROM ssc_affiliate_payments WHERE affiliate_id=${input.id}::uuid) ON CONFLICT(id) DO NOTHING RETURNING id`,
 db`INSERT INTO ssc_affiliate_audit(actor_id,action,detail) SELECT ${actor},'payment',jsonb_build_object('paymentId',${input.requestId}::text) WHERE EXISTS(SELECT 1 FROM ssc_affiliate_payments WHERE id=${input.requestId}::uuid AND recorded_by=${actor}) AND NOT EXISTS(SELECT 1 FROM ssc_affiliate_audit WHERE action='payment' AND detail->>'paymentId'=${input.requestId})`,
 db`SELECT id FROM ssc_affiliate_payments WHERE id=${input.requestId}::uuid AND affiliate_id=${input.id}::uuid AND amount_cents=${input.amountCents} AND reference=${input.reference} AND paid_on=${input.paidOn}::date`,
 ];}
export async function mutateAffiliate(raw:unknown,actor:string){
 const parsed=affiliateMutation.safeParse(raw);if(!parsed.success)throw new AffiliateInputError(parsed.error.issues[0]?.message||'Check these details.');const input=parsed.data;await ensureAffiliates();const db=inventoryDb();
 if(input.action==='payment'){const result=await db.transaction(affiliatePaymentQueries(input,actor));if(!result[3].length)throw new AffiliateInputError('Payment exceeds the current amount owed. Refresh the balance before recording it.');return;}
 const id=input.action==='create'?randomUUID():'id' in input?input.id:undefined;
 const queries=[];
 if(input.action==='create')queries.push(db`INSERT INTO ssc_affiliates(id,name,email,commission_cents) VALUES(${id}::uuid,${input.name},${input.email},${input.commissionCents})`);
 if(input.action==='create'||input.action==='code')queries.push(db`INSERT INTO ssc_affiliate_codes(code,affiliate_id,label,discount_cents) VALUES(${input.code},${id}::uuid,${input.label},${input.discountCents})`);
 if(input.action==='edit')queries.push(db`UPDATE ssc_affiliates SET name=${input.name},email=${input.email},commission_cents=${input.commissionCents} WHERE id=${input.id}::uuid RETURNING id`);
 if(input.action==='offer')queries.push(db`UPDATE ssc_affiliate_codes SET discount_cents=${input.discountCents},label=${input.label} WHERE code=${input.code} RETURNING code`);
 if(input.action==='toggle')queries.push(db`UPDATE ssc_affiliate_codes SET active=${input.active} WHERE code=${input.code} RETURNING code`);
 queries.push(db`INSERT INTO ssc_affiliate_audit(actor_id,action,detail) VALUES(${actor},${input.action},${JSON.stringify({...input,id})}::jsonb)`);
 try{await db.transaction(queries);}catch(e){if((e as {code?:string}).code==='23505'||String((e as Error).message).includes('OFFER_CODE_EXISTS'))throw new AffiliateInputError('That code already exists. Choose another.');throw e;}
}
export class AffiliateInputError extends Error{}
