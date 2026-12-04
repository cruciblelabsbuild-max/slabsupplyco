import {createHash} from "node:crypto";
import {inventoryDb} from "./inventory-db";
import {ensureCardPricing,readPricingRecords} from "./card-pricing-store";
import {catalogSnapshot} from "./inventory-catalog";
import {calculateCardPrice} from "./card-pricing";
import {approvedPriceCheck,type PriceCheckOffers} from "./price-check-core";
import {priceChecksSchema} from "../db/price-checks/schema";
let ready:Promise<void>|undefined;
export function ensurePriceChecks(){return ready||=(async()=>{await ensureCardPricing();const db=inventoryDb();await db.transaction(priceChecksSchema.map(sql=>db.query(sql)));})().catch(e=>{ready=undefined;throw e;});}
export function priceCheckSession(request:Request){const token=request.headers.get('x-ssc-price-session')||'';return /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(token)?createHash('sha256').update(token).digest('hex'):null;}
export type PriceReview={slug:string;enabled:boolean;discountCents:number;minimumCents:number;revision:number};
export async function priceCheckReviews(){await ensurePriceChecks();return await inventoryDb()`SELECT product_slug AS slug,enabled,discount_cents AS "discountCents",minimum_cents AS "minimumCents",revision FROM ssc_price_check_reviews` as PriceReview[];}
export async function publicPriceChecks(session:string|null){
 await ensurePriceChecks();
 const [reviews,records,selection,stock]=await Promise.all([priceCheckReviews(),readPricingRecords(),catalogSnapshot(),inventoryDb()`SELECT slug,status FROM ssc_inventory`]);
 const eligible=reviews.filter(r=>r.enabled&&selection.products.some(c=>c.slug===r.slug&&c.saleChannel!=='grail')&&selection.units.some(c=>c.productSlug===r.slug&&stock.some(s=>s.slug===c.slug&&s.status==='available'))).map(r=>r.slug as string);
 const offers:PriceCheckOffers={};
 if(session){const rows=await inventoryDb()`SELECT * FROM ssc_price_check_offers WHERE session_hash=${session} AND expires_at>now()`;for(const o of rows){const review=reviews.find(r=>r.slug===o.product_slug),record=records.find(r=>r.slug===o.product_slug);if(!review||!record||!eligible.includes(o.product_slug))continue;const price=calculateCardPrice(record.retailCents,record.discountBps);if(o.original_cents!==Math.round(price.member*100)||o.retail_cents!==record.retailCents)continue;const discount=approvedPriceCheck(o.original_cents,Math.min(o.discount_cents,review.discountCents),review.minimumCents);if(!discount)continue;offers[o.product_slug]={slug:o.product_slug,originalCents:o.original_cents,discountCents:discount,finalCents:o.original_cents-discount,retailCents:o.retail_cents,expiresAt:new Date(o.expires_at).toISOString()};}}
 return {eligible,offers};
}
export async function checkPrice(session:string,slug:string,qa=false){
 const state=await publicPriceChecks(session);await inventoryDb()`INSERT INTO ssc_price_check_events(session_hash,product_slug,event,qa) VALUES(${session},${slug},'check',${qa})`;
 if(state.offers[slug])return state.offers[slug];if(!state.eligible.includes(slug))return null;
 const record=(await readPricingRecords()).find(r=>r.slug===slug),review=(await priceCheckReviews()).find(r=>r.slug===slug);if(!record||!review)return null;
 const original=Math.round(calculateCardPrice(record.retailCents,record.discountBps).member*100),discount=approvedPriceCheck(original,review.discountCents,review.minimumCents);if(!discount)return null;
 await inventoryDb()`INSERT INTO ssc_price_check_offers(session_hash,product_slug,original_cents,discount_cents,final_cents,retail_cents,review_revision) VALUES(${session},${slug},${original},${discount},${original-discount},${record.retailCents},${review.revision}) ON CONFLICT DO NOTHING`;
 return (await publicPriceChecks(session)).offers[slug]||null;
}
export async function recordPriceReveal(session:string,slug:string,qa=false){await ensurePriceChecks();await inventoryDb()`WITH revealed AS(UPDATE ssc_price_check_offers SET revealed_at=now() WHERE session_hash=${session} AND product_slug=${slug} AND revealed_at IS NULL AND expires_at>now() RETURNING product_slug) INSERT INTO ssc_price_check_events(session_hash,product_slug,event,qa) SELECT ${session},product_slug,'reveal',${qa} FROM revealed`;}

export async function priceCheckMetrics(){await ensurePriceChecks();const db=inventoryDb();const rows=await db`SELECT (SELECT count(*)::int FROM ssc_price_check_events WHERE event='check' AND NOT qa) AS checks,(SELECT count(*)::int FROM ssc_price_check_events WHERE event='reveal' AND NOT qa) AS reveals,(SELECT count(*)::int FROM ssc_checkouts WHERE status='paid' AND COALESCE((payload->'metadata'->>'price_check_discount_cents')::int,0)>0) AS purchases`;return rows[0] as {checks:number;reveals:number;purchases:number};}

export async function savePriceCheckReview(input:{slug:string;enabled:boolean;discountCents:number;minimumCents:number;revision:number},actorId:string){
 if(!actorId)throw Error('Admin identity is required.');await ensurePriceChecks();const discount=input.discountCents,minimum=input.minimumCents;
 const db=inventoryDb();const rows=await db`WITH previous AS(SELECT to_jsonb(r) AS value FROM ssc_price_check_reviews r WHERE product_slug=${input.slug}), saved AS(INSERT INTO ssc_price_check_reviews(product_slug,enabled,discount_cents,minimum_cents,updated_by) SELECT ${input.slug},${input.enabled},${discount},${minimum},${actorId} WHERE ${input.revision}::int=0 ON CONFLICT DO NOTHING RETURNING *), updated AS(UPDATE ssc_price_check_reviews SET enabled=${input.enabled},discount_cents=${discount},minimum_cents=${minimum},revision=revision+1,updated_by=${actorId},updated_at=now() WHERE product_slug=${input.slug} AND revision=${input.revision}::int RETURNING *) , changes AS(SELECT * FROM saved UNION ALL SELECT * FROM updated), audit AS(INSERT INTO ssc_price_check_review_audit(product_slug,actor_id,previous_value,saved_value) SELECT product_slug,${actorId},(SELECT value FROM previous),to_jsonb(changes) FROM changes RETURNING id) SELECT revision FROM changes WHERE EXISTS(SELECT 1 FROM audit)`;return rows[0]?.revision as number|undefined;
}
