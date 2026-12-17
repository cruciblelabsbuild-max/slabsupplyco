import Stripe from 'stripe';
import {membershipPromotion,monthlyMembershipPromotion} from '../lib/membership-plan';
const apply=process.env.SSC_CONFIGURE_MEMBERSHIP_PLANS==='true';
async function configure(mode:'test'|'live'){
 const prefix=mode==='live'?'STRIPE_LIVE_':'STRIPE_',key=process.env[prefix+'SECRET_KEY']||'';
 if(!(mode==='live'?/^(?:sk|rk)_live_/:/^(?:sk|rk)_test_/).test(key))throw Error(`Missing ${mode} Stripe configuration`);
 const stripe=new Stripe(key,{timeout:15000,maxNetworkRetries:2}),live=mode==='live';
 const annual=await stripe.prices.retrieve(process.env[prefix+'ANNUAL_PRICE_ID']||'',{expand:['product']});
 if(annual.livemode!==live||!annual.active||annual.unit_amount!==14900||annual.currency!=='usd'||annual.recurring?.interval!=='year'||annual.recurring.interval_count!==1)throw Error('Legacy annual Price mismatch');
 const annualProduct=typeof annual.product==='string'?annual.product:annual.product.id;
 async function price(product:string,amount:number,interval:'year'|'month',version:string){
  const prices=await stripe.prices.list({product,active:true,limit:100});
  const found=prices.data.find(p=>p.metadata.ssc_plan_version===version&&p.unit_amount===amount&&p.currency==='usd'&&p.recurring?.interval===interval&&p.recurring.interval_count===1&&p.livemode===live);
  return found||stripe.prices.create({product,currency:'usd',unit_amount:amount,recurring:{interval},nickname:interval==='year'?'Annual membership':'Monthly membership',metadata:{site:'slabsupplyco',ssc_plan_version:version}},{idempotencyKey:`ssc-${mode}-plan-price-${version}`});
 }
 const products=await stripe.products.list({active:true,limit:100});
 const monthly=products.data.find(p=>p.metadata?.site==='slabsupplyco'&&p.metadata.membership_plan==='monthly')||await stripe.products.create({name:'Slab Supply Membership',metadata:{site:'slabsupplyco',membership_plan:'monthly'}},{idempotencyKey:`ssc-${mode}-monthly-membership-product-v1`});
 if(monthly.livemode!==live||monthly.id===annualProduct)throw Error('Monthly product isolation mismatch');
 const [annualPrice,monthlyPrice]=await Promise.all([price(annualProduct,14999,'year','annual-14999-v1'),price(monthly.id,1999,'month','monthly-1999-v1')]);
 const id=monthlyMembershipPromotion.couponId;
 let coupon:Stripe.Coupon|Stripe.DeletedCoupon|null=null;
 try{coupon=await stripe.coupons.retrieve(id,{expand:['applies_to']});}catch(error){if((error as {code?:string}).code!=='resource_missing')throw error;}
 if(!coupon&&Date.now()<membershipPromotion.endsAt)coupon=await stripe.coupons.create({id,name:'First-month offer',amount_off:400,currency:'usd',duration:'once',redeem_by:Math.floor(monthlyMembershipPromotion.endsAt/1000)-1,applies_to:{products:[monthly.id]},metadata:{site:'slabsupplyco',membership_plan:'monthly'}},{idempotencyKey:`ssc-${mode}-monthly-first-month-2026-v1`});
 if(coupon&&!('deleted' in coupon))coupon=await stripe.coupons.retrieve(coupon.id,{expand:['applies_to']});
 if(coupon&&(coupon.deleted||coupon.livemode!==live||coupon.amount_off!==400||coupon.currency!=='usd'||coupon.duration!=='once'||coupon.applies_to?.products?.length!==1||coupon.applies_to.products[0]!==monthly.id||coupon.redeem_by!==Math.floor(monthlyMembershipPromotion.endsAt/1000)-1))throw Error('Monthly intro coupon mismatch');
 let portals:Stripe.BillingPortal.Configuration[]=[];
 const configured=process.env[prefix+'PORTAL_CONFIGURATION_ID'];
 if(configured)portals=[await stripe.billingPortal.configurations.retrieve(configured)];
 else portals=(await stripe.billingPortal.configurations.list({active:true,limit:100})).data.filter(p=>p.metadata?.site==='slabsupplyco');
 if(!portals.length)portals=[await stripe.billingPortal.configurations.create({features:{payment_method_update:{enabled:true},subscription_cancel:{enabled:true,mode:'at_period_end'},subscription_update:{enabled:false}},metadata:{site:'slabsupplyco'}})];
 for(const portal of portals){
  if(portal.livemode!==live||!portal.active||!portal.features.payment_method_update.enabled||!portal.features.subscription_cancel.enabled||portal.features.subscription_cancel.mode!=='at_period_end')throw Error('Portal settings mismatch');
  if(portal.features.subscription_update.enabled)await stripe.billingPortal.configurations.update(portal.id,{features:{subscription_update:{enabled:false}}});
 }
 const checkoutChecks:{plan:string;amountCents:number;expired:boolean}[]=[];
 if(process.env.SSC_VERIFY_UNPAID_MEMBERSHIP_CHECKOUTS==='true'){
  const intro=Date.now()<membershipPromotion.endsAt;
  const examples=[{plan:'annual',price:intro?annual.id:annualPrice.id,coupon:intro?membershipPromotion.couponId:null,amount:intro?9900:14999},{plan:'monthly',price:monthlyPrice.id,coupon:intro?id:null,amount:intro?1599:1999},{plan:'standard-annual',price:annualPrice.id,coupon:null,amount:14999}];
  for(const example of examples){
   let session:Stripe.Checkout.Session|null=null;
   try{
    session=await stripe.checkout.sessions.create({mode:'subscription',line_items:[{price:example.price,quantity:1}],...(example.coupon?{discounts:[{coupon:example.coupon}]}:{}),allowed_payment_method_types:['card'],success_url:'https://www.slabsupply.co/join',cancel_url:'https://www.slabsupply.co/join',metadata:{site:'slabsupplyco',qa_only:'true',purpose:'membership-plan-unpaid-preflight'}});
    if(session.livemode!==live||session.status!=='open'||session.payment_status!=='unpaid'||session.amount_total!==example.amount||session.subscription)throw Error('Unpaid membership checkout mismatch: '+example.plan);
   }finally{
    if(session?.status==='open'){
     const expired=await stripe.checkout.sessions.expire(session.id);
     if(expired.status!=='expired')throw Error('QA checkout expiration failed');
     checkoutChecks.push({plan:example.plan,amountCents:session.amount_total||0,expired:true});
    }
   }
  }
 }
 return {mode,legacyAnnualPriceId:annual.id,annualProductId:annualProduct,standardAnnualPriceId:annualPrice.id,monthlyProductId:monthly.id,monthlyPriceId:monthlyPrice.id,monthlyCouponId:coupon?.id||null,portalConfigurationId:portals[0].id,checkoutChecks};
}
if(apply){
 try{
  const modes=process.env.SSC_MEMBERSHIP_SETUP_MODES==='test'?['test'] as const:['test','live'] as const;
  for(const mode of modes)console.log('SSC_MEMBERSHIP_SETUP_RESULT '+JSON.stringify(await configure(mode)));
 }catch(error){console.error('Membership plan configuration failed: '+(error instanceof Error?error.message:'unknown error'));process.exitCode=1;}
}
