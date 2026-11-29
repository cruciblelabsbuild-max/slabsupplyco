import Stripe from 'stripe';
import {neon} from '@neondatabase/serverless';
import {validAnnualPrice,siteOrigin} from './billing-config';
import {membershipPromotion,membershipPromotionActive} from './membership-plan';
import {validMembershipCoupon} from './membership-offer';
import {ensureReferralCoupon} from './affiliate-discounts';
export function liveStagingStripe(){
 const key=process.env.STRIPE_LIVE_SECRET_KEY;
 if(process.env.VERCEL_ENV!=='production'||process.env.STRIPE_MODE==='live'||!key||!/^(sk|rk)_live_/.test(key))throw Error('Live staging is unavailable.');
 return new Stripe(key,{maxNetworkRetries:2,timeout:15000});
}
export class LiveBillingCheckError extends Error{
 constructor(public check:string,public providerCode:string){super('Live billing check failed.');}
}
async function checked<T>(check:string,run:()=>Promise<T>):Promise<T>{try{return await run();}catch(error){const code=(error as {code?:string})?.code;throw new LiveBillingCheckError(check,typeof code==='string'&&/^[a-z_]{1,60}$/.test(code)?code:'unavailable');}}
export async function liveBillingReadiness(){
 const stripe=liveStagingStripe(),price=await checked('annualPrice',()=>stripe.prices.retrieve(process.env.STRIPE_LIVE_ANNUAL_PRICE_ID||'')),product=typeof price.product==='string'?price.product:price.product.id;
 const coupon=membershipPromotionActive()?await checked('firstYearOffer',()=>stripe.coupons.retrieve(membershipPromotion.couponId,{expand:['applies_to']})):null;
 const portal=await checked('billingPortal',()=>stripe.billingPortal.configurations.retrieve(process.env.STRIPE_LIVE_PORTAL_CONFIGURATION_ID||''));
 const liveUrl=process.env.INVENTORY_LIVE_DATABASE_URL,sourceUrl=process.env.INVENTORY_DATABASE_URL||process.env.INVENTORY_POSTGRES_URL||process.env.INVENTORY_URL;
 if(!liveUrl||!sourceUrl||new URL(liveUrl).pathname===new URL(sourceUrl).pathname)throw Error('Live database isolation is unavailable.');
 const db=neon(liveUrl),launch=(await db`SELECT product_count,unit_count FROM ssc_launch_migrations WHERE id='launch-inventory-2026-v1' OR id LIKE 'admin-inventory-reconciliation-%' ORDER BY applied_at DESC LIMIT 1`)[0];
 const counts=(await db`SELECT (SELECT count(*)::int FROM ssc_catalog_products) AS products,(SELECT count(*)::int FROM ssc_catalog_units) AS units,(SELECT count(*)::int FROM ssc_catalog_products WHERE card->>'saleChannel'='grail') AS grails,(SELECT count(*)::int FROM ssc_checkouts) AS checkouts,(SELECT count(*)::int FROM ssc_membership_activation) AS memberships`)[0];
 const permissions=await Promise.allSettled([
  stripe.customers.list({limit:1}),stripe.subscriptions.list({limit:1}),stripe.invoices.list({limit:1}),stripe.checkout.sessions.list({limit:1}),stripe.refunds.list({limit:1}),stripe.events.list({limit:1}),
 ]);
 const permissionNames=['customers','subscriptions','invoices','checkoutSessions','refunds','events'];
 const permissionChecks=Object.fromEntries(permissions.map((result,index)=>[permissionNames[index],result.status==='fulfilled']));
 const account=await stripe.accounts.retrieve(null).catch(()=>null);
 const accountStatus=account?{chargesEnabled:account.charges_enabled,payoutsEnabled:account.payouts_enabled,detailsSubmitted:account.details_submitted}:null;
 const checks={requiredReadPermissions:permissions.every(result=>result.status==='fulfilled'),annualPrice:price.livemode&&validAnnualPrice(price),firstYearOffer:!coupon||validMembershipCoupon(coupon,product,true),billingPortal:portal.livemode&&portal.active&&portal.features.payment_method_update.enabled&&portal.features.subscription_cancel.enabled&&portal.features.subscription_cancel.mode==='at_period_end',webhookSecret:Boolean(process.env.STRIPE_LIVE_WEBHOOK_SECRET?.startsWith('whsec_')),isolatedInventory:Boolean(launch&&launch.product_count===counts.products&&launch.unit_count===counts.units&&counts.grails===1),checkoutStillTest:process.env.STRIPE_MODE!=='live'};
 return {ready:Object.values(checks).every(Boolean),checks,permissionChecks,accountStatus,inventory:{products:counts.products,units:counts.units,grails:counts.grails},existingLiveActivity:{checkouts:counts.checkouts,memberships:counts.memberships}};
}
/** Unpaid provider validation only: immediately expire every session, never return a checkout URL. */
export async function probeLiveCheckout(requestId:string){
 if(process.env.STRIPE_LIVE_STAGING_ENABLED==='false'||!membershipPromotionActive())throw Error('Checkout probe is unavailable.');
 const readiness=await liveBillingReadiness();if(!readiness.ready)throw Error('Complete live configuration before testing checkout.');
 const stripe=liveStagingStripe(),price=await stripe.prices.retrieve(process.env.STRIPE_LIVE_ANNUAL_PRICE_ID!),referral=await checked('referralCoupon',()=>ensureReferralCoupon(stripe,price,1000,true));
 const results=[];
 for(const [label,coupon,expected] of [['first-year',membershipPromotion.couponId,9900],['referral-discount',referral.membership_offer,8900]] as const){
  let session:Stripe.Checkout.Session|undefined;
  try{
   session=await checked('unpaidCheckout',()=>stripe.checkout.sessions.create({mode:'subscription',line_items:[{price:price.id,quantity:1}],discounts:[{coupon}],success_url:siteOrigin()+'/join',cancel_url:siteOrigin()+'/join',metadata:{source:'ssc-live-unpaid-preflight',request_id:requestId}},{idempotencyKey:`ssc-live-preflight-${requestId}-${label}`}));
   if(!session.livemode||session.payment_status!=='unpaid'||session.status!=='open'||session.customer||session.amount_total!==expected||session.amount_subtotal!==14900)throw Error('Live checkout amounts did not match.');
  }finally{
   if(session){const expired=await stripe.checkout.sessions.expire(session.id);if(expired.status!=='expired'||expired.payment_status!=='unpaid')throw Error('Checkout probe could not be expired.');}
  }
  results.push({offer:label,subtotalCents:14900,totalCents:expected,expired:true,paid:false});
 }
 return {checks:results,customerCreated:false,chargeCreated:false};
}
