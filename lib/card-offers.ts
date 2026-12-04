import {inventoryDb} from './inventory-db';
import {ensureAffiliates} from './affiliates';
import {cardOffersSchema} from '../db/card-offers/schema';
import {CardOfferError,cardOfferInput,cardOfferDiscount,type CardOffer,type CardOfferQuote} from './card-offer-core';
let ready:Promise<void>|undefined;
export function ensureCardOffers(){return ready||=(async()=>{await ensureAffiliates();const db=inventoryDb();await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-card-offer-schema',0))`,...cardOffersSchema.split('-- statement').map(s=>db.query(s))]);})().catch(e=>{ready=undefined;throw e;});}
function offerRecord(r:Record<string,unknown>):CardOffer{return {code:String(r.code),label:String(r.label),percentBps:Number(r.percent_bps),capCents:Number(r.cap_cents),expiresAt:r.expires_at?new Date(String(r.expires_at)).toISOString():null,maxUses:r.max_uses===null?null:Number(r.max_uses),perMemberLimit:Number(r.per_member_limit),firstOrderOnly:Boolean(r.first_order_only),active:Boolean(r.active),revision:Number(r.revision)};}
export async function cardOfferData(){
 await ensureCardOffers();const rows=await inventoryDb()`SELECT o.*,count(c.id) FILTER(WHERE c.status IN ('paid','refunded') AND f.checkout_id IS NULL)::int AS used,count(c.id) FILTER(WHERE c.status IN ('creating','open'))::int AS pending FROM ssc_card_offers o LEFT JOIN ssc_card_offer_claims r ON r.code=o.code LEFT JOIN ssc_checkouts c ON c.id=r.checkout_id LEFT JOIN ssc_checkout_conflicts f ON f.checkout_id=c.id GROUP BY o.code ORDER BY o.created_at DESC,o.code`;
 return rows.map(r=>({...offerRecord(r),used:Number(r.used),pending:Number(r.pending)}));
}
export async function saveCardOffer(raw:Record<string,unknown>,actor:string){
 const input=cardOfferInput(raw),create=raw.action==='create';
 if(!create&&(raw.action!=='edit'||!Number.isSafeInteger(raw.revision)||Number(raw.revision)<1))throw new CardOfferError('Refresh the offers before saving.');
 await ensureCardOffers();const db=inventoryDb();
 try{
  const detail=JSON.stringify({...input,action:raw.action});
  const write=create?
   db`WITH saved AS (INSERT INTO ssc_card_offers(code,label,percent_bps,cap_cents,expires_at,max_uses,per_member_limit,first_order_only,active,created_by) VALUES(${input.code},${input.label},${input.percentBps},${input.capCents},${input.expiresAt}::timestamptz,${input.maxUses},${input.perMemberLimit},${input.firstOrderOnly},${input.active},${actor}) RETURNING code) INSERT INTO ssc_card_offer_audit(code,actor_id,detail) SELECT code,${actor},${detail}::jsonb FROM saved RETURNING code`:
   db`WITH saved AS (UPDATE ssc_card_offers SET label=${input.label},percent_bps=${input.percentBps},cap_cents=${input.capCents},expires_at=${input.expiresAt}::timestamptz,max_uses=${input.maxUses},per_member_limit=${input.perMemberLimit},first_order_only=${input.firstOrderOnly},active=${input.active},revision=revision+1,updated_at=now() WHERE code=${input.code} AND revision=${Number(raw.revision)} RETURNING code) INSERT INTO ssc_card_offer_audit(code,actor_id,detail) SELECT code,${actor},${detail}::jsonb FROM saved RETURNING code`;
  const result=await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended(${'ssc-offer-code:'+input.code},0))`,write]);
  if(!result[1].length)throw new CardOfferError('This offer changed. Refresh before saving.');
 }catch(e){if(e instanceof CardOfferError)throw e;if((e as {code?:string}).code==='23505'||String((e as Error).message).includes('OFFER_CODE_EXISTS'))throw new CardOfferError('That code already exists. Choose another.');throw e;}
}
export async function quoteCardOffer(code:string,userId:string|null,subtotalCents:number,exceptCheckout?:string):Promise<CardOfferQuote|null>{
 await ensureCardOffers();const db=inventoryDb(),raw=(await db`SELECT * FROM ssc_card_offers WHERE code=${code}`)[0];if(!raw)return null;
 const offer=offerRecord(raw);if(!offer.active||offer.expiresAt&&Date.parse(offer.expiresAt)<=Date.now())throw new CardOfferError('This card code is paused or expired.');
 if(subtotalCents<1)throw new CardOfferError('Add a card to your bag to use this code. Membership fees are excluded.');
 const [usage]=await db`SELECT count(*)::int AS used,count(*) FILTER(WHERE r.user_id=${userId||''})::int AS member_used FROM ssc_card_offer_claims r JOIN ssc_checkouts c ON c.id=r.checkout_id WHERE r.code=${code} AND c.id IS DISTINCT FROM ${exceptCheckout||null}::uuid AND c.status IN ('creating','open','paid','refunded') AND NOT EXISTS(SELECT 1 FROM ssc_checkout_conflicts f WHERE f.checkout_id=c.id)`;
 if(offer.maxUses!==null&&Number(usage.used)>=offer.maxUses||userId&&Number(usage.member_used)>=offer.perMemberLimit)throw new CardOfferError('This card code has reached its usage limit.');
 if(userId&&offer.firstOrderOnly&&(await db`SELECT 1 FROM ssc_checkouts c WHERE c.user_id=${userId} AND cardinality(c.slugs)>0 AND c.status IN ('paid','refunded') AND NOT EXISTS(SELECT 1 FROM ssc_checkout_conflicts f WHERE f.checkout_id=c.id) LIMIT 1`).length)throw new CardOfferError('This code is for your first paid card order.');
 const discountCents=cardOfferDiscount(subtotalCents,offer);if(discountCents<1||subtotalCents-discountCents<50)throw new CardOfferError('This code needs a card subtotal that leaves at least $0.50 after the discount.');
 return {kind:'cards',code,discountCents,subtotalCents,totalCents:subtotalCents-discountCents,percentBps:offer.percentBps,capCents:offer.capCents,revision:offer.revision,firstOrderOnly:offer.firstOrderOnly};
}
export function cardOfferMetadata(offer:CardOfferQuote|undefined){return offer?{card_offer_code:offer.code,card_offer_revision:String(offer.revision),card_original_cents:String(offer.subtotalCents),card_discount_cents:String(offer.discountCents)}:{};}
export function cardOfferFailure(error:unknown){const message=error instanceof Error?error.message:String(error);return /CARD_OFFER_/.test(message)?new CardOfferError(message.includes('FIRST_ORDER')?'This code is for your first paid card order.':message.includes('LIMIT')?'This card code has reached its usage limit.':'This card code changed or is no longer available. Review your bag and try again.'):error;}
