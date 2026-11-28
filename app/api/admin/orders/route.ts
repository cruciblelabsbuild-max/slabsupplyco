import {refundCreditOrder,validCreditOrderId} from "../../../../lib/credit-orders";
import {queueCreditShipping} from "../../../../lib/shipping/orders";
import {after} from "next/server";
import {tradeActor} from "../../../../lib/trades/access";
import {getAdminOrder,listAdminOrders,recordOrderProgress,validOrderId} from "../../../../lib/admin-orders";
import {authorizeOrderShipping,processOrderShippingQueue,queueOrderShipping} from "../../../../lib/shipping/orders";
import {shippingOperation} from "../../../../lib/shipping/operations";
import {getStripe} from "../../../../lib/stripe";
import {completeAddress} from "../../../../lib/shipping/config";
import {canRetryOrderShipping} from "../../../../lib/admin-order-flow";
export const dynamic="force-dynamic";
export const maxDuration=300;
const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request){
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:"Admin access required."},{status:403,headers});
 const query=new URL(request.url).searchParams,id=query.get("id"),cursor=query.get("cursor");
 if(id&&!validOrderId(id)||cursor&&!validOrderId(cursor))return Response.json({message:"Invalid order reference."},{status:400,headers});
 try{return Response.json(id?{order:await getAdminOrder(id)}:await listAdminOrders(cursor||undefined),{headers});}catch{return Response.json({message:"Orders could not load. Refresh to try again."},{status:503,headers});}
}
export async function POST(request:Request){
 if(request.headers.get("origin")!==new URL(request.url).origin)return Response.json({message:"Invalid request origin."},{status:403,headers});
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:"Admin access required."},{status:403,headers});
 try{
  const raw=await request.text();if(raw.length>2000)return Response.json({message:"Request too large."},{status:413,headers});
  const body=JSON.parse(raw);if(!body||!validOrderId(body.id)||!["approve","retry","pack","handoff","address","refund-credit"].includes(body.action))return Response.json({message:"Invalid order action."},{status:400,headers});
  const order=await getAdminOrder(body.id);
  if(order.payment!=="paid"||!order.shippingEligible)return Response.json({message:"Verify the payment and inventory-backed order before fulfillment."},{status:409,headers});
  if(body.action==="refund-credit"){
   if(!validCreditOrderId(order.id)||body.confirm!==true)return Response.json({message:"Confirm returning this order’s store credit."},{status:400,headers});
   await refundCreditOrder(order.id,actor.member.id);return Response.json({order:await getAdminOrder(order.id)},{headers});
  }else if(body.action==="address"){
   const input=body.address;const keys=["name","line1","line2","city","region","postalCode"] as const;
   if(!input||keys.some(key=>typeof input[key]!=="string"||input[key].length>159||/[\u0000-\u001f\u007f]/.test(input[key]))||!/^([A-Z]{2})$/.test(input.region)||!/^\d{5}(-\d{4})?$/.test(input.postalCode))return Response.json({message:"Enter a complete US delivery address, two-letter state and ZIP code."},{status:400,headers});
   const address={name:input.name.trim(),line1:input.line1.trim(),line2:input.line2.trim(),city:input.city.trim(),region:input.region,postalCode:input.postalCode,country:"US",...(order.email?{email:order.email}:{})};
   if(!completeAddress(address))return Response.json({message:"Enter a complete delivery address."},{status:400,headers});
   if(!order.shipping){if(validCreditOrderId(order.id))await queueCreditShipping(order.id);else await queueOrderShipping(await getStripe().checkout.sessions.retrieve(order.id));}
   const current=await getAdminOrder(order.id);if(!current.shipping)return Response.json({message:"The shipping record could not be prepared."},{status:409,headers});
   await shippingOperation("order",current.shipping.id,"correct",actor.member.id,{address});
  }else if(body.action==="approve"){
   if(order.shipping?.approved)return Response.json({order},{headers});
   await authorizeOrderShipping(order.id,actor.member.id);
  }else if(body.action==="retry"){
   if(!canRetryOrderShipping(order.shipping))return Response.json({message:"This shipment requires reconciliation before it can be retried."},{status:409,headers});
   await shippingOperation("order",order.shipping!.id,"retry",actor.member.id);
  }else await recordOrderProgress(order,body.action,actor.member.id);
  if(body.action==="approve"||body.action==="retry"||body.action==="address")after(async()=>{try{await processOrderShippingQueue();}catch{/* Durable shipping job is retried by the existing worker. */}});
  return Response.json({order:await getAdminOrder(order.id)},{headers});
 }catch{return Response.json({message:"The order could not be updated. Refresh its details before trying again."},{status:409,headers});}
}
