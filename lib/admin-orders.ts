import type Stripe from "stripe";
import {getStripe} from "./stripe";
import {inventoryDb} from "./inventory-db";
import {ensureShipping,shippingEvent} from "./shipping/store";
import {visibleShippingDocument} from "./shipping/mode";
import {cardOrderFromSession,bagOrderFromSession,orderCharge,type OrderCard} from "./member-orders";
import type {CreatedShipment,ShippingAddress} from "./shipping/types";
import {canRecordOrderProgress} from "./admin-order-flow";
import type {FulfillmentProgress,OrderShippingStatus,OrderPaymentStatus} from "./admin-order-flow";
export type AdminOrder={id:string;created:number;name:string;email:string;totalCents:number;membershipCents:number;items:OrderCard[];payment:OrderPaymentStatus;reviewError:string|null;shipping:OrderShippingStatus|null;address:ShippingAddress|null;progress:FulfillmentProgress;shippingEligible:boolean};
let initialized:Promise<void>|undefined;
export function ensureOrderAdmin(){return initialized||=(async()=>{await ensureShipping();await inventoryDb()`CREATE TABLE IF NOT EXISTS ssc_order_admin(session_id text PRIMARY KEY,packed_at timestamptz,packed_by text,handed_off_at timestamptz,handed_off_by text)`;})().catch(error=>{initialized=undefined;throw error;});}
export const validOrderId=(id:unknown):id is string=>typeof id==="string"&&/^cs_test_[A-Za-z0-9]{10,200}$/.test(id);
async function adminOrder(session:Stripe.Checkout.Session):Promise<AdminOrder|null>{
 const userId=session.metadata?.clerk_user_id;
 if(!userId||session.livemode||session.status!=="complete"||session.payment_status!=="paid"||!["bag-order-v2","card-order-v1"].includes(session.metadata?.kind||""))return null;
 const stripe=getStripe();let parsed=null;let reviewError:string|null=null;let payment:OrderPaymentStatus="review";
 try{
  parsed=session.metadata?.kind==="bag-order-v2"?bagOrderFromSession(session,(await stripe.checkout.sessions.listLineItems(session.id,{limit:100,expand:["data.price.product"]})).data,userId):cardOrderFromSession(session,userId);
  if(!parsed)throw Error();
  const charge=await orderCharge(stripe,session);if(!charge)throw Error();
  payment=charge.refunded?"refunded":charge.amount_refunded>0?"partially-refunded":"paid";
 }catch{reviewError="Payment or item details could not be verified. Refresh before fulfillment.";}
 const db=inventoryDb();
 const [jobs,records,reservations,conflicts]=await Promise.all([db`SELECT id,status,reason,approved_at,environment,address,provider_result,creation_started_at,label_contents IS NOT NULL AS has_label FROM ssc_order_shipping WHERE session_id=${session.id}`,db`SELECT packed_at,handed_off_at FROM ssc_order_admin WHERE session_id=${session.id}`,db`SELECT c.id FROM ssc_checkouts c WHERE c.session_id=${session.id} AND c.user_id=${userId} AND c.status='paid' AND c.id::text=${session.metadata?.reservation_id||""} AND cardinality(c.slugs)=(SELECT count(*) FROM ssc_inventory i WHERE i.slug=ANY(c.slugs) AND i.status='sold' AND i.sold_session=${session.id})`,db`SELECT c.status,f.last_error FROM ssc_checkouts c JOIN ssc_checkout_conflicts f ON f.checkout_id=c.id WHERE c.session_id=${session.id}`]);
 if(conflicts[0])reviewError=conflicts[0].status==="refunded"?"Stock conflict: card order refunded. Do not fulfill.":`Stock conflict: refund pending. Do not fulfill.${conflicts[0].last_error?" "+conflicts[0].last_error:""}`;
 const job=jobs[0],shipment=job?.provider_result as CreatedShipment|undefined;
 const a=session.collected_information?.shipping_details,raw=a?.address;
 const address:ShippingAddress|null=job?.address||(raw?{name:a?.name||"",line1:raw.line1||"",line2:raw.line2||undefined,city:raw.city||"",region:raw.state||"",postalCode:raw.postal_code||"",country:raw.country||""}:null);
 const iso=(value:unknown)=>value?new Date(String(value)).toISOString():null;
 return {id:session.id,created:session.created,name:session.customer_details?.name||a?.name||"Member",email:session.customer_details?.email||"",totalCents:session.amount_total||0,membershipCents:parsed?.membershipCents||0,items:parsed?.items||[],payment,reviewError,address,shippingEligible:!!parsed&&session.metadata?.kind==="bag-order-v2"&&reservations.length===1,progress:{packedAt:iso(records[0]?.packed_at),handedOffAt:iso(records[0]?.handed_off_at)},shipping:job?{id:job.id,status:job.status,reason:job.reason,approved:!!job.approved_at,environment:job.environment,creationStarted:!!job.creation_started_at,hasLabel:!!job.has_label&&!!shipment&&visibleShippingDocument(shipment),trackingNumber:shipment?.trackingNumbers?.[0],trackingUrl:shipment?.trackingUrl,carrier:shipment?.carrier}:null};
}
export async function listAdminOrders(cursor?:string){
 await ensureOrderAdmin();
 const page=await getStripe().checkout.sessions.list({status:"complete",limit:50,...(cursor?{starting_after:cursor}:{})});
 const orders:AdminOrder[]=[];
 // Bound Stripe concurrency while preserving newest-first ordering.
 for(let i=0;i<page.data.length;i+=5){const batch=await Promise.all(page.data.slice(i,i+5).map(adminOrder));orders.push(...batch.filter((order):order is AdminOrder=>!!order));}
 return {orders,nextCursor:page.has_more?page.data.at(-1)?.id||null:null};
}
export async function getAdminOrder(id:string){await ensureOrderAdmin();if(!validOrderId(id))throw Error("Invalid order.");const order=await adminOrder(await getStripe().checkout.sessions.retrieve(id));if(!order)throw Error("Order not found.");return order;}
export async function recordOrderProgress(order:AdminOrder,action:"pack"|"handoff",actor:string){
 if(!canRecordOrderProgress(order.payment,order.shipping,order.progress,action,order.shippingEligible)||!order.shipping)throw Error("Verify the payment, label and preceding fulfillment steps before recording this action.");
 const db=inventoryDb();await db`INSERT INTO ssc_order_admin(session_id) VALUES(${order.id}) ON CONFLICT DO NOTHING`;
 if(action==="pack")await db`UPDATE ssc_order_admin SET packed_at=coalesce(packed_at,now()),packed_by=coalesce(packed_by,${actor}) WHERE session_id=${order.id}`;
 else {const rows=await db`UPDATE ssc_order_admin SET handed_off_at=coalesce(handed_off_at,now()),handed_off_by=coalesce(handed_off_by,${actor}) WHERE session_id=${order.id} AND packed_at IS NOT NULL RETURNING session_id`;if(!rows.length)throw Error("Confirm packing before handing the order to the carrier.");}
 await shippingEvent(order.shipping.id,"outbound",`order-${action}:${order.id}`,{actor,action:action==="pack"?"order_packed":"order_handed_to_carrier"});
}
