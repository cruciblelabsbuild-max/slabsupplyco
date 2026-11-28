import type Stripe from "stripe";
export async function orderCharge(stripe:Stripe,session:Pick<Stripe.Checkout.Session,"payment_intent"|"invoice">) {
  let intent=session.payment_intent;
  if(!intent && session.invoice) {
    const payments=await stripe.invoicePayments.list({invoice:typeof session.invoice==="string"?session.invoice:session.invoice.id,status:"paid",limit:10});
    intent=payments.data.find(payment=>payment.payment.type==="payment_intent")?.payment.payment_intent??null;
  }
  if(!intent)return null;
  const payment=typeof intent==="string"?await stripe.paymentIntents.retrieve(intent,{expand:["latest_charge"]}):intent;
  return typeof payment.latest_charge==="object"?payment.latest_charge:null;
}
