import {capturePaidCheckout,dispatchConversions} from "../../../../lib/meta/server";
import {billingEvent} from "../../../../lib/billing-events";
import {matchesStripeMode,stripeWebhookSecret} from "../../../../lib/stripe-mode";
import {registerActivation} from "../../../../lib/membership-activation";
import {dispatchEmails} from "../../../../lib/email/dispatch";
import {after} from "next/server";
import {captureStripeEmail} from "../../../../lib/email/events";
import {NextResponse} from "next/server";
import {getStripe} from "../../../../lib/stripe";
import {queueOrderShipping} from "../../../../lib/shipping/orders";
import {reconcileCheckout} from "../../../../lib/inventory";
export const runtime="nodejs";
export const maxDuration=300;
export async function POST(request:Request){
 const secret=stripeWebhookSecret(),signature=request.headers.get("stripe-signature");
 if(!secret||!signature)return NextResponse.json({message:"Webhook not configured."},{status:400});
 const stripe=getStripe();let event;
 try{event=stripe.webhooks.constructEvent(await request.text(),signature,secret);}catch{return NextResponse.json({message:"Invalid webhook signature."},{status:400});}
 if(!matchesStripeMode(event))return NextResponse.json({message:"Payment environment mismatch."},{status:400});
 try{
  if(["checkout.session.completed","checkout.session.async_payment_succeeded","checkout.session.expired"].includes(event.type)){
   const session=event.data.object as import("stripe").default.Checkout.Session;
   const verified=await stripe.checkout.sessions.retrieve(session.id,{expand:["subscription"]});
   await reconcileCheckout(verified);
   try{await capturePaidCheckout(verified);}catch{/* The billing worker independently recovers confirmed conversions. */}
   if(verified.metadata?.clerk_user_id)await registerActivation(verified,verified.metadata.clerk_user_id);
   if(process.env.SHIPPO_AUTOMATION_ENABLED==="true"){try{await queueOrderShipping(verified);}catch{/* Shipping cannot roll back a verified payment or inventory update; the shipping worker retries. */}}
  }
  await billingEvent(event);
  after(async()=>{try{await captureStripeEmail(event);}catch{/* The durable Stripe event scanner retries independently. */}await dispatchEmails();try{await dispatchConversions();}catch{/* Durable queue retries independently. */}});
  return NextResponse.json({received:true});
 }catch(error){console.error("Inventory webhook reconciliation failed",error instanceof Error?error.message:"Unknown error");return NextResponse.json({message:"Retry inventory update."},{status:500});}
}
