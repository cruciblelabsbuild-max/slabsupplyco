import type Stripe from 'stripe';
/** Stripe rejects empty submit messages. Also repairs older queued payloads on retry. */
export function validCheckoutText(params:Stripe.Checkout.SessionCreateParams):Stripe.Checkout.SessionCreateParams{
 const text=params.custom_text;
 if(!text||typeof text!=='object'||!text.submit||typeof text.submit!=='object'||typeof text.submit.message!=='string'||text.submit.message.trim())return params;
 const {submit:ignored,...otherText}=text;
 const {custom_text:removed,...rest}=params;
 return Object.keys(otherText).length?{...rest,custom_text:otherText}:rest;
}
