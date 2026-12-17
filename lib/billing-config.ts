import {stripeMode,stripeSecret,stripePlanPriceId,stripePlanProductId} from "./stripe-mode";
import { annualMembership,membershipPlanQuote,type MembershipPlan } from "./membership-plan";
export type BillingMode = "test" | "live";
// Live billing requires separate credentials, database and explicit activation.
export function billingConfig(env: Record<string, string | undefined> = process.env,plan:MembershipPlan='annual') {
  const mode=stripeMode(env);let configured=false;try{stripeSecret(env);configured=true;}catch{}
  const portalUrl=safePortalUrl(mode==='live'?env.STRIPE_LIVE_CUSTOMER_PORTAL_URL:env.STRIPE_CUSTOMER_PORTAL_URL,mode);
  const paymentReady=configured&&(mode==='test'||Boolean(env.INVENTORY_LIVE_DATABASE_URL&&env.STRIPE_LIVE_WEBHOOK_SECRET&&env.STRIPE_LIVE_ACTIVATION_APPROVED==='true'));
  const priceId=stripePlanPriceId(plan,env);
  const ready=paymentReady&&env.STRIPE_MEMBERSHIP_ENROLLMENT_ENABLED!=='false'&&Boolean(priceId)&&Boolean(portalUrl||(mode==='live'&&env.STRIPE_LIVE_PORTAL_CONFIGURATION_ID));
  return {mode,ready,paymentReady,priceId,portalUrl,plan};
}
export function safePortalUrl(value: string | undefined,mode:BillingMode="test") {
  try {
    const url = new URL(value || "");
    return url.protocol === "https:" && url.hostname === "billing.stripe.com" && (mode==="test"?url.pathname.startsWith("/p/login/test_"):/^\/p\/login\/(?!test_)[A-Za-z0-9]+$/.test(url.pathname)) && !url.username && !url.password ? url.toString() : null;
  } catch { return null; }
}
export function siteOrigin(env: Record<string, string | undefined> = process.env) {
  const value = env.APP_URL || "https://slabsupplyco.vercel.app";
  const url = new URL(value);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash || (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) throw new Error("APP_URL must be an HTTPS origin (or a localhost preview).");
  return url.origin;
}
export function validAnnualPrice(price: { active: boolean; currency: string; unit_amount: number | null; type: string; recurring: { interval: string; interval_count: number; usage_type: string } | null }) {
  return price.active && price.currency === annualMembership.currency && price.unit_amount === annualMembership.regularAmountCents && price.type === "recurring" && price.recurring?.interval === "year" && price.recurring.interval_count === 1 && price.recurring.usage_type === "licensed";
}

// Explicit deployment origins only; never trust an arbitrary request Host.
export function checkoutOrigin(value: string | null, env: Record<string, string | undefined> = process.env) {
  const allowed = new Set([siteOrigin(env), "https://www.slabsupply.co", "https://slabsupply.co", "https://slabsupplyco.vercel.app"]);
  return value && allowed.has(value) ? value : null;
}

export function validMembershipPrice(price:{id:string;active:boolean;livemode?:boolean;currency:string;unit_amount:number|null;type:string;product:string|{id:string;active?:boolean;deleted?:unknown};recurring:{interval:string;interval_count:number;usage_type?:string}|null},plan:MembershipPlan,env:Record<string,string|undefined>=process.env,now=Date.now()){
 const quote=membershipPlanQuote(plan,now),product=typeof price.product==='string'?price.product:price.product.id;
 return price.id===stripePlanPriceId(plan,env,now)&&price.active&&price.livemode===(stripeMode(env)==='live')&&price.currency===quote.currency&&price.unit_amount===quote.recurringCents&&price.type==='recurring'&&price.recurring?.interval===quote.interval&&price.recurring.interval_count===1&&price.recurring.usage_type==='licensed'&&!!stripePlanProductId(plan,env)&&product===stripePlanProductId(plan,env)&&(typeof price.product==='string'||price.product.active!==false&&!price.product.deleted);
}
