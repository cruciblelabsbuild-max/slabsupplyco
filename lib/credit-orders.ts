import {publicPriceChecks} from "./price-checks";
import {cardDiscountPlan,priceCheckCards} from "./price-check-core";
import {quoteCardOffer,cardOfferMetadata,cardOfferFailure} from "./card-offers";
import {allocateCardOffer} from "./card-offer-core";
import {ensurePurchaseLimits} from './purchase-limits';
import {assertGrailPurchase} from './grail-purchase';
import {createHash} from 'node:crypto';
import {catalogSnapshot} from './inventory-catalog';
import {pricingSnapshot} from './card-pricing-store';
import {bagTotals,checkoutSlugs} from './bag';
import {ensureCredit} from './store-credit';
import {inventoryDb} from './inventory-db';
import {profileAddress} from './shipping/config';
import type {CardOrder} from './member-orders';
import type {ShippingAddress} from './shipping/types';
export const validCreditOrderId=(value:unknown):value is string=>typeof value==='string'&&/^credit_[a-f0-9-]{36}$/.test(value);
export async function creditOrdersForUser(userId:string){await ensureCredit();const rows=await inventoryDb()`SELECT o.order_id,o.snapshot,o.created_at,c.status FROM ssc_credit_orders o JOIN ssc_checkouts c ON c.id=o.checkout_id WHERE o.user_id=${userId} AND c.user_id=${userId} AND c.status IN ('paid','refunded') ORDER BY o.created_at DESC`;return rows.map(r=>({...r.snapshot,status:r.status==='refunded'?'refunded':'paid',id:r.order_id,created:Math.floor(new Date(r.created_at).getTime()/1000)})) as CardOrder[];}
export async function getCreditOrder(id:string,userId?:string){if(!validCreditOrderId(id))throw Error('Order not found.');await ensureCredit();const rows=userId?await inventoryDb()`SELECT o.*,c.status FROM ssc_credit_orders o JOIN ssc_checkouts c ON c.id=o.checkout_id WHERE o.order_id=${id} AND o.user_id=${userId} AND c.user_id=${userId}`:await inventoryDb()`SELECT o.*,c.status FROM ssc_credit_orders o JOIN ssc_checkouts c ON c.id=o.checkout_id WHERE o.order_id=${id}`;const row=rows[0];if(!row||!['paid','refunded'].includes(row.status))throw Error('Order not found.');return {checkoutId:row.checkout_id,userId:row.user_id,order:{...row.snapshot,status:row.status==='refunded'?'refunded':'paid',id:row.order_id,created:Math.floor(new Date(row.created_at).getTime()/1000)} as CardOrder};}
export async function payCreditOrder(input:{userId:string;slugs:string[];requestId:string;priceCheckSession?:string|null;expectedCardCents?:number;cardOfferCode?:string;profile:unknown;name:string;email:string}){
 await ensurePurchaseLimits();
 if(!/^[a-f0-9-]{36}$/.test(input.requestId))throw Error('Please retry checkout.');
 const address=profileAddress(input.profile);if(!address||address.country!=='US')throw Error('Save a complete US shipping address in your profile before using credit.');
 const selection=(await catalogSnapshot()).units,slugs=checkoutSlugs(input.slugs,selection),totals=bagTotals(slugs,await pricingSnapshot(),selection);
 await assertGrailPurchase(slugs,selection,input.userId);
 let offer=input.cardOfferCode?await quoteCardOffer(input.cardOfferCode,input.userId,totals.memberCents):undefined;
 if(input.cardOfferCode&&!offer)throw Error("This card code is not available.");
 const plan=cardDiscountPlan(totals.cards,(await publicPriceChecks(input.priceCheckSession||null)).offers,offer);offer=plan.promo;
 const netCents=plan.totalCents,originals=priceCheckCards(totals.cards,{}),cards=offer?allocateCardOffer(originals,offer.discountCents):priceCheckCards(totals.cards,plan.priceChecks);
 if(input.expectedCardCents!==undefined&&input.expectedCardCents!==netCents)throw Error('Your card price changed. Review your bag before payment.');
 const items=cards.map(c=>({slug:c.slug,name:c.name,grade:c.grade,image:c.image,originalMemberCents:c.originalMemberCents,extraDiscountCents:c.priceCheckDiscountCents,cardCents:Math.round(c.member*100),retailCents:Math.round(c.retail*100)}));
 const shipping={name:address.name,address:{line1:address.line1,line2:address.line2||null,city:address.city,state:address.region,postal_code:address.postalCode,country:'US'}};
 const snapshot={items,name:items[0].name,grade:items[0].grade,slug:items[0].slug,image:items[0].image,cardCents:netCents,retailCents:totals.retailCents,membershipCents:0,totalCents:0,creditUsedCents:netCents,status:'paid',shipping,memberName:input.name,email:input.email,physicalCount:totals.physicalCount};
 const payload={metadata:{...cardOfferMetadata(offer||undefined),requested_card_offer_code:input.cardOfferCode||'',price_check_discount_cents:String(plan.promo?0:plan.checkDiscountCents),kind:'credit-order-v1',clerk_user_id:input.userId,card_cents:String(netCents),membership_cents:'0',credit_cents:String(netCents)}};
 const hash=createHash('sha256').update(JSON.stringify([input.userId,slugs,items,shipping,offer||null])).digest('hex');await ensureCredit();
 let result;try{result=offer?await inventoryDb()`SELECT ssc_pay_card_offer_credit_order(${input.requestId}::uuid,${input.userId},${hash},${slugs}::text[],${JSON.stringify(payload)}::jsonb,${netCents},${JSON.stringify(snapshot)}::jsonb) AS result`:await inventoryDb()`SELECT ssc_pay_credit_order(${input.requestId}::uuid,${input.userId},${hash},${slugs}::text[],${JSON.stringify(payload)}::jsonb,${netCents},${JSON.stringify(snapshot)}::jsonb) AS result`;}catch(error){throw cardOfferFailure(error);}
 return result[0].result as {id:string;status:'paid'};
}
export function creditOrderAddress(order:CardOrder):ShippingAddress{const s=order.shipping,a=s?.address;return {name:s?.name||'',line1:a?.line1||'',line2:a?.line2||undefined,city:a?.city||'',region:a?.state||'',postalCode:a?.postal_code||'',country:a?.country||''};}

export async function refundCreditOrder(id:string,actor:string){const record=await getCreditOrder(id);await ensureCredit();await inventoryDb().transaction(creditRefundQueries(id,record.checkoutId,record.userId,actor));}
export function creditRefundQueries(id:string,checkoutId:string,userId:string,actor:string){const db=inventoryDb();return [
 db`SELECT pg_advisory_xact_lock(hashtextextended(${'ssc-credit:'+userId},0))`,
 db`SELECT id FROM ssc_checkouts WHERE id=${checkoutId}::uuid AND user_id=${userId} FOR UPDATE`,
 db`INSERT INTO ssc_wallet_entries(id,user_id,amount_cents,reason,source_id) SELECT ${'refund-credit:'+id},s.user_id,s.amount_cents,'purchase_refund',${id} FROM ssc_credit_spend s JOIN ssc_checkouts c ON c.id=s.checkout_id WHERE s.checkout_id=${checkoutId}::uuid AND s.status='posted' AND c.status='paid' AND c.session_id=${id} ON CONFLICT DO NOTHING`,
 db`UPDATE ssc_checkouts SET status='refunded' WHERE id=${checkoutId}::uuid AND EXISTS(SELECT 1 FROM ssc_wallet_entries WHERE id=${'refund-credit:'+id})`,
 db`INSERT INTO ssc_billing_worker_config(key,value) VALUES(${'refund-actor:'+id},${actor}) ON CONFLICT DO NOTHING`,
 ];}
