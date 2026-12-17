import {isMembershipMetadata} from './membership-plan';
import {verifiedMembershipItem} from './membership-subscription-core';
import {signedInAccounts} from "./signed-in-accounts";
import {visitorJourneys} from "./visitor-journeys";
import {matchesStripeMode} from "./stripe-mode";
import {ensureCredit} from "./store-credit";
import {clerkClient} from "@clerk/nextjs/server";
import {summarizeMemberInterests} from "./member-interest-summary";
import {grailCycle} from "./grail-cycle";
import type Stripe from "stripe";
import {getStripe} from "./stripe";
import {bagOrderFromSession,cardOrderFromSession,orderCharge} from "./member-orders";
import {paidMembershipCents} from "./membership-offer";
import {analyticsRange,summarizeSales,dayMs,type AnalyticsRange,type AnalyticsSale,matchesInventoryOrder} from "./analytics-core";
import {ensureAnalytics} from "./analytics-store";
import {inventoryDb} from "./inventory-db";
import {catalogSnapshot} from "./inventory-catalog";
import {ensureShipping} from "./shipping/store";
import {listTrades,tradeSummary} from "./trades/store";
import {ensureGrails} from "./grail-data";

// Use the same inventory-backed order scope for revenue and fulfillment.
// Historical test checkouts stay in the order history, outside launch reporting.
async function currentInventoryOrders(){
 await ensureCredit();await catalogSnapshot();const db=inventoryDb();
 return db`SELECT c.id,c.session_id,c.user_id,c.slugs FROM ssc_checkouts c WHERE c.status IN ('paid','refunded') AND cardinality(c.slugs)>0 AND cardinality(c.slugs)=(SELECT count(DISTINCT i.slug) FROM ssc_inventory i JOIN ssc_catalog_units u ON u.slug=i.slug WHERE i.slug=ANY(c.slugs) AND i.status='sold' AND i.sold_session=c.session_id)`;
}
async function paymentSales(range:AnalyticsRange,orders:Awaited<ReturnType<typeof currentInventoryOrders>>){
 const stripe=getStripe(),sales:AnalyticsSale[]=[],seen=new Set<string>();let unverified=0;
 const sessions:Stripe.Checkout.Session[]=[];
 for await(const session of stripe.checkout.sessions.list({status:"complete",created:{gte:range.previousFrom/1000,lt:range.to/1000},limit:100}))sessions.push(session);
 for(let i=0;i<sessions.length;i+=5)await Promise.all(sessions.slice(i,i+5).map(async session=>{
  const m=session.metadata,userId=m?.clerk_user_id;
  if(!matchesStripeMode(session)||!userId||session.payment_status!=="paid"||session.currency!=="usd"||session.client_reference_id!==userId)return;
  const isCard=["bag-order-v2","card-order-v1"].includes(m.kind||"");
  if(!isCard&&!isMembershipMetadata(m))return;
  const inventoryOrder=isCard?orders.find(row=>row.session_id===session.id&&row.user_id===userId&&String(row.id)===m.reservation_id):null;
  if(isCard&&!inventoryOrder)return;
  const order=isCard?(m.kind==="bag-order-v2"?bagOrderFromSession(session,(await stripe.checkout.sessions.listLineItems(session.id,{limit:100,expand:["data.price.product"]})).data,userId):cardOrderFromSession(session,userId)):null;
  if(isCard&&order&&!matchesInventoryOrder(order.items.map(item=>item.slug),inventoryOrder!.slugs as string[])){unverified++;return;}
  const membership=isCard?paidMembershipCents(session):session.amount_total;
  if((isCard&&!order)||membership===null||!isCard&&session.amount_total!==membership){unverified++;return;}
  const charge=await orderCharge(stripe,session);if(!charge){unverified++;return;}
  if(seen.has(charge.id))return;seen.add(charge.id);
  sales.push({id:session.id,at:session.created*1000,userId,creditCents:order?.creditUsedCents||0,cardCents:order?.cardCents||0,membershipCents:membership,refundCents:charge.amount_refunded,items:(order?.items||[]).map(item=>({slug:item.slug,name:item.name,cents:item.cardCents}))});
 }));
 for await(const invoice of stripe.invoices.list({status:"paid",created:{lt:range.to/1000},limit:100})){
  const m=invoice.parent?.subscription_details?.metadata,at=(invoice.status_transitions.paid_at||invoice.created)*1000;
  if(invoice.currency!=="usd"||invoice.billing_reason!=="subscription_cycle"||!isMembershipMetadata(m)||!m?.clerk_user_id||at<range.previousFrom||at>=range.to)continue;
  const charge=await orderCharge(stripe,{invoice:invoice.id,payment_intent:null});if(!charge){unverified++;continue;}if(seen.has(charge.id))continue;seen.add(charge.id);
  sales.push({id:`renewal:${invoice.id}`,at,userId:m.clerk_user_id,cardCents:0,membershipCents:invoice.amount_paid,refundCents:charge.amount_refunded,items:[]});
 }
 const creditOrders=await inventoryDb()`SELECT o.*,c.status FROM ssc_credit_orders o JOIN ssc_checkouts c ON c.id=o.checkout_id WHERE c.status IN ('paid','refunded') AND o.created_at>=${new Date(range.previousFrom).toISOString()}::timestamptz AND o.created_at<${new Date(range.to).toISOString()}::timestamptz`;
 for(const row of creditOrders){const order=row.snapshot;if(!orders.some(o=>o.session_id===row.order_id&&o.user_id===row.user_id))continue;sales.push({id:row.order_id,at:new Date(row.created_at).getTime(),userId:row.user_id,cardCents:order.cardCents,creditCents:order.creditUsedCents,membershipCents:0,refundCents:0,items:order.items.map((item:{slug:string;name:string;cardCents:number})=>({slug:item.slug,name:item.name,cents:item.cardCents}))});}
 return {sales,unverified,current:summarizeSales(sales,range.from,range.to),previous:summarizeSales(sales,range.previousFrom,range.from)};
}
async function memberships(range:AnalyticsRange){
 const active=new Set<string>(),ending=new Set<string>(),ended=new Set<string>();
 for await(const sub of getStripe().subscriptions.list({status:"all",limit:100})){
  const id=sub.metadata.clerk_user_id;if(!matchesStripeMode(sub)||!verifiedMembershipItem(sub)||!id)continue;
  if(sub.status==="active"){active.add(id);if(sub.cancel_at_period_end)ending.add(id);}
  if(sub.ended_at&&sub.ended_at*1000>=range.from&&sub.ended_at*1000<range.to)ended.add(id);
 }
 let interests:ReturnType<typeof summarizeMemberInterests>|null=null;
 try{const profiles:{favoritePokemon?:unknown;collectingFocus?:unknown}[]=[];const ids=[...active],client=await clerkClient();for(let i=0;i<ids.length;i+=100){const users=await client.users.getUserList({userId:ids.slice(i,i+100),limit:100});for(const user of users.data){if(user.privateMetadata.tradeAdmin===true)continue;const profile=user.privateMetadata.memberProfile;if(profile&&typeof profile==="object"&&!Array.isArray(profile))profiles.push(profile);else profiles.push({collectingFocus:user.privateMetadata.collectingFocus});}}interests=summarizeMemberInterests(profiles);}catch{/* Profile interest availability is separate from Stripe membership counts. */}
 return {active:active.size,renewalCanceled:ending.size,ended:ended.size,interests};
}
async function traffic(range:AnalyticsRange){
 await ensureAnalytics();const db=inventoryDb(),from=new Date(range.from).toISOString(),to=new Date(range.to).toISOString(),previous=new Date(range.previousFrom).toISOString();
 const [totals,pages,cards]=await Promise.all([
 db`SELECT count(*) FILTER(WHERE event='page_view' AND created_at>=${from}::timestamptz)::int AS views,count(DISTINCT session_id) FILTER(WHERE event='page_view' AND created_at>=${from}::timestamptz)::int AS visits,count(DISTINCT session_id) FILTER(WHERE event='bag_add' AND created_at>=${from}::timestamptz)::int AS bag_visits,count(DISTINCT session_id) FILTER(WHERE event='page_view' AND path='/join' AND created_at>=${from}::timestamptz)::int AS join_visits,count(DISTINCT session_id) FILTER(WHERE event='page_view' AND created_at<${from}::timestamptz)::int AS previous_visits FROM ssc_usage_events WHERE NOT EXISTS(SELECT 1 FROM ssc_visit_sessions v WHERE v.id=session_id AND v.qa_run_id IS NOT NULL) AND created_at>=${previous}::timestamptz AND created_at<${to}::timestamptz`,
 db`SELECT path,count(*)::int AS views,count(DISTINCT session_id)::int AS visits FROM ssc_usage_events WHERE NOT EXISTS(SELECT 1 FROM ssc_visit_sessions v WHERE v.id=session_id AND v.qa_run_id IS NOT NULL) AND event='page_view' AND created_at>=${from}::timestamptz AND created_at<${to}::timestamptz GROUP BY path ORDER BY views DESC LIMIT 12`,
 db`SELECT coalesce(u.product_slug,nullif(e.slug,'')) AS slug,count(*) FILTER(WHERE event='page_view')::int AS views,count(*) FILTER(WHERE event='bag_add')::int AS adds FROM ssc_usage_events e LEFT JOIN ssc_catalog_units u ON u.slug=e.slug WHERE NOT EXISTS(SELECT 1 FROM ssc_visit_sessions v WHERE v.id=e.session_id AND v.qa_run_id IS NOT NULL) AND e.slug<>'' AND created_at>=${from}::timestamptz AND created_at<${to}::timestamptz GROUP BY coalesce(u.product_slug,nullif(e.slug,''))`,
 ]);
 return {views:Number(totals[0].views),visits:Number(totals[0].visits),bagVisits:Number(totals[0].bag_visits),joinVisits:Number(totals[0].join_visits),previousVisits:Number(totals[0].previous_visits),pages:pages.map(row=>({path:String(row.path),views:Number(row.views),visits:Number(row.visits)})),cards:cards.map(row=>({slug:String(row.slug),views:Number(row.views),adds:Number(row.adds)}))};
}
async function operations(range:AnalyticsRange,orders:Awaited<ReturnType<typeof currentInventoryOrders>>){
 await Promise.all([ensureShipping(),ensureGrails()]);const db=inventoryDb(),[catalog,trades,stock,credit,shipping,grails]=await Promise.all([
 catalogSnapshot(),listTrades(),db`SELECT u.product_slug,i.status,count(*)::int AS units FROM ssc_catalog_units u JOIN ssc_inventory i ON i.slug=u.slug GROUP BY u.product_slug,i.status`,
 db`SELECT coalesce(sum(greatest(ssc_wallet_balance(user_id),0)),0)::text AS cents FROM (SELECT user_id FROM ssc_trade_credit UNION SELECT user_id FROM ssc_wallet_entries) owners`,
 db`SELECT count(*) FILTER(WHERE s.status IS NULL OR s.approved_at IS NULL)::int AS review,count(*) FILTER(WHERE s.approved_at IS NOT NULL AND s.status IN ('pending','preparing','creating','provider_created'))::int AS pending,count(*) FILTER(WHERE s.status IN ('blocked','error','unknown'))::int AS exceptions,count(*) FILTER(WHERE s.status IN ('label_created','sandbox_ready'))::int AS labels,count(*) FILTER(WHERE s.status='in_transit')::int AS transit FROM ssc_checkouts c LEFT JOIN ssc_order_shipping s ON s.session_id=c.session_id WHERE c.status='paid' AND c.session_id=ANY(${orders.map(row=>String(row.session_id))}::text[])`,
 db`SELECT coalesce(c.name,i.details->>'name','Member suggestion') AS name,coalesce(c.grade,i.details->>'grade','') AS grade,i.target_month,count(*)::int AS votes FROM ssc_grail_interests i LEFT JOIN ssc_grail_candidates c ON c.id=i.candidate_id WHERE i.active AND i.target_month=${grailCycle().next} GROUP BY coalesce(c.name,i.details->>'name','Member suggestion'),coalesce(c.grade,i.details->>'grade',''),i.target_month ORDER BY votes DESC LIMIT 10`,
 ]);
 const summary=tradeSummary(trades);
 return {products:catalog.products.map(card=>({slug:card.slug,name:card.name,grade:card.grade,image:card.image})),canonical:Object.fromEntries(catalog.units.map(unit=>[unit.slug,unit.productSlug])),stock:stock.map(row=>({slug:String(row.product_slug),status:String(row.status),units:Number(row.units)})),trade:{active:summary.active.length,pendingCents:summary.pendingCents,availableCents:Number(credit[0].cents),submitted:trades.filter(t=>t.state!=="draft"&&Date.parse(t.createdAt)>=range.from&&Date.parse(t.createdAt)<range.to).length},shipping:{review:Number(shipping[0].review),pending:Number(shipping[0].pending),exceptions:Number(shipping[0].exceptions),labels:Number(shipping[0].labels),transit:Number(shipping[0].transit)},grails:grails.map(row=>({name:String(row.name),grade:String(row.grade),month:String(row.target_month),votes:Number(row.votes)}))};
}
async function buildAnalytics(range:AnalyticsRange){
 const orderScope=await currentInventoryOrders().then(value=>({value,error:null}),error=>({value:null,error}));
 const scopedOrders=()=>{if(orderScope.error||!orderScope.value)throw orderScope.error||Error("Inventory orders unavailable");return orderScope.value;};
 const sources=await Promise.allSettled([Promise.resolve().then(()=>paymentSales(range,scopedOrders())),memberships(range),Promise.resolve().then(()=>operations(range,scopedOrders())),traffic(range),visitorJourneys(range),signedInAccounts(range)]);
 const sales=sources[0].status==="fulfilled"?sources[0].value:null,members=sources[1].status==="fulfilled"?sources[1].value:null,ops=sources[2].status==="fulfilled"?sources[2].value:null,usage=sources[3].status==="fulfilled"?sources[3].value:null;
 const warnings=sources.flatMap((source,index)=>source.status==="rejected"?[`${["Sales","Memberships","Operations","Website activity","Visitor journeys","Signed-in accounts"][index]} could not load. Refresh to retry.`]:[]);
 const cards=new Map<string,{slug:string;name:string;views:number;adds:number;units:number;revenue:number;available:number;listed:boolean}>();
 for(const product of ops?.products||[])cards.set(product.slug,{slug:product.slug,name:product.name,views:0,adds:0,units:0,revenue:0,listed:true,available:ops!.stock.filter(s=>s.slug===product.slug&&s.status==="available").reduce((n,s)=>n+s.units,0)});
 for(const row of usage?.cards||[]){const card=cards.get(row.slug);if(card){card.views+=row.views;card.adds+=row.adds;}}
 for(const sale of sales?.sales||[]){if(sale.at<range.from||sale.at>=range.to)continue;for(const item of sale.items){const slug=ops?.canonical[item.slug]||item.slug;const card=cards.get(slug);if(card){card.units++;card.revenue+=item.cents;}}}
 const daily=Array.from({length:range.days},(_,i)=>{const at=range.from+i*dayMs,values=summarizeSales(sales?.sales||[],at,at+dayMs);return {day:new Date(at).toISOString().slice(0,10),netCents:values.netCents,cardCents:values.cardCents,membershipCents:values.membershipCents};});
 const inventory=ops?{available:ops.stock.filter(s=>s.status==="available").reduce((n,s)=>n+s.units,0),reserved:ops.stock.filter(s=>s.status==="reserved").reduce((n,s)=>n+s.units,0),sold:ops.stock.filter(s=>s.status==="sold").reduce((n,s)=>n+s.units,0)}:null;
 return {signedInAccounts:sources[5].status==="fulfilled"?sources[5].value:null,journeys:sources[4].status==="fulfilled"?sources[4].value:null,range,updatedAt:new Date().toISOString(),sales:sales?{current:sales.current,previous:sales.previous,unverified:sales.unverified}:null,members,traffic:usage?{...usage,cards:undefined}:null,trade:ops?.trade||null,shipping:ops?.shipping||null,grails:ops?.grails||[],grailMonth:grailCycle().next,inventory,cards:[...cards.values()],daily,warnings};
}
export type BusinessAnalytics=Awaited<ReturnType<typeof buildAnalytics>>;
const cache=new Map<string,{expires:number;data:BusinessAnalytics}>();
export async function businessAnalytics(start?:string|null,end?:string|null,fresh=false){const range=analyticsRange(start,end),key=`${range.start}:${range.end}`;const cached=cache.get(key);if(!fresh&&cached&&cached.expires>Date.now())return cached.data;const data=await buildAnalytics(range);if(cache.size>30)cache.clear();cache.set(key,{expires:Date.now()+60000,data});return data;}
