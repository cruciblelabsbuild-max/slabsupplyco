import Stripe from "stripe";
import {stripeSecret} from "./stripe-mode";
export function getStripe() {
  const key=stripeSecret();
  return new Stripe(key, { maxNetworkRetries: 2, timeout: 15000 });
}
