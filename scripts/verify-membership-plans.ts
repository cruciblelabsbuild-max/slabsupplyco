import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import Stripe from 'stripe';
import {bagCheckoutParams} from '../lib/bag-checkout';
import {bagCards,bagTotals} from '../lib/bag';
import {cardOfferDiscount,type CardOfferQuote} from '../lib/card-offer-core';
import {membershipPlanQuote,membershipPromotion,monthlyMembershipPromotion,type MembershipPlan} from '../lib/membership-plan';
import {stripeMode,stripeSecret} from '../lib/stripe-mode';
import {validMembershipPrice} from '../lib/billing-config';
import {ensureCampaignCoupon} from '../lib/membership-campaign';
import {verifiedMembershipItem} from '../lib/membership-subscription-core';
import {membershipPeriod} from '../lib/membership-period';
import {isOwnedTestMembership} from '../lib/member-subscription';

// Explicit opt-in and a test-key boundary prevent this probe from running against real billing.
const enabled=process.env.SSC_VERIFY_MEMBERSHIP_PLANS==='true';
type Check={name:string;[key:string]:unknown};
const checks:Check[]=[],cleanupErrors:string[]=[],runId=randomUUID(),qaUser=`qa_membership_${runId.replaceAll('-','')}`;
const safeError=(error:unknown)=>error instanceof Error?error.message.replace(/\b(?:sk|rk)_(?:test|live)_[A-Za-z0-9]+\b/g,'[redacted]'):'Unknown probe error';
const output=(value:Record<string,unknown>)=>console.log(JSON.stringify(value));
const mark=(name:string,values:Record<string,unknown>={})=>{const check={name,...values};checks.push(check);output({stage:'verified',...check});};
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
const idOf=(value:string|{id:string}|null|undefined)=>typeof value==='string'?value:value?.id;

async function main(){
 if(!enabled)throw Error('Set SSC_VERIFY_MEMBERSHIP_PLANS=true to run isolated Stripe TEST verification.');
 if(stripeMode()!=='test')throw Error('This probe runs only in Stripe test mode.');
 const secret=stripeSecret();if(!/^(sk|rk)_test_/.test(secret))throw Error('A Stripe test key is required.');
 const stripe=new Stripe(secret,{timeout:15000,maxNetworkRetries:2}),clockIds:string[]=[],customerIds:string[]=[],sessionIds:string[]=[],inlinePrices=new Set<string>(),inlineProducts=new Set<string>();
 let failure:unknown;
 const now=Math.floor(Date.now()/1000),futureAnnual=Math.floor(membershipPromotion.endsAt/1000)+3600;
 const metadata=(plan:MembershipPlan,at:number,priceId:string)=>{const q=membershipPlanQuote(plan,at*1000);return {qa:'true',qa_run:runId,phase:'test',clerk_user_id:qaUser,membership:plan==='annual'&&q.recurringCents===14900?'founding-annual':plan,membership_plan:plan,membership_price:priceId,membership_interval:q.interval,membership_recurring_cents:String(q.recurringCents),membership_cents:String(q.recurringCents),initial_membership_cents:String(q.membershipCents),membership_terms_version:q.termsVersion};};
 async function createClock(label:string,at=now){const clock=await stripe.testHelpers.testClocks.create({frozen_time:at,name:`SSC membership QA ${label} ${runId}`},{idempotencyKey:`ssc-qa-${runId}-clock-${label}`});assert.equal(clock.livemode,false);clockIds.push(clock.id);return clock;}
 async function createCustomer(clock:Stripe.TestHelpers.TestClock,label:string,method?:string){const customer=await stripe.customers.create({email:'qa@example.com',name:'Slab Supply isolated billing QA',test_clock:clock.id,metadata:{qa:'true',qa_run:runId},...(method?{payment_method:method,invoice_settings:{default_payment_method:method}}:{})},{idempotencyKey:`ssc-qa-${runId}-customer-${label}`});assert.equal(customer.livemode,false);customerIds.push(customer.id);return customer;}
 async function advance(clockId:string,target:number,label:string){
  output({stage:'advancing-clock',label});await stripe.testHelpers.testClocks.advance(clockId,{frozen_time:target},{idempotencyKey:`ssc-qa-${runId}-advance-${clockId}-${target}`});
  const deadline=Date.now()+45000;
  while(Date.now()<deadline){const clock=await stripe.testHelpers.testClocks.retrieve(clockId);if(clock.status==='ready'){assert.equal(clock.frozen_time,target);return;}if(clock.status==='internal_failure')throw Error(`Stripe test clock failed during ${label}.`);await sleep(2000);}
  throw Error(`Stripe test clock timed out during ${label}.`);
 }
 async function invoiceFor(sub:Stripe.Subscription){const id=idOf(sub.latest_invoice);assert.ok(id);return stripe.invoices.retrieve(id);}
 async function waitInvoicePaid(id:string,expected:number){
  const deadline=Date.now()+45000;
  while(Date.now()<deadline){const invoice=await stripe.invoices.retrieve(id);assert.equal(invoice.livemode,false);if(invoice.status==='paid'){assert.equal(invoice.amount_paid,expected);assert.equal(invoice.currency,'usd');return invoice;}await sleep(2000);}
  throw Error('Stripe did not confirm the expected test invoice payment.');
 }
 async function ensureTestVisa(customer:string,label:string){const method=await stripe.paymentMethods.attach('pm_card_visa',{customer},{idempotencyKey:`ssc-qa-${runId}-attach-${label}`});assert.equal(method.livemode,false);await stripe.customers.update(customer,{invoice_settings:{default_payment_method:method.id}});return method.id;}
 try{
  const monthlyId=process.env.STRIPE_MONTHLY_PRICE_ID||'',legacyAnnualId=process.env.STRIPE_ANNUAL_PRICE_ID||'',standardAnnualId=process.env.STRIPE_STANDARD_ANNUAL_PRICE_ID||'';
  assert.ok(monthlyId&&legacyAnnualId&&standardAnnualId,'All three test Prices must be configured.');
  const [monthlyPrice,legacyAnnualPrice,standardAnnualPrice]=await Promise.all([stripe.prices.retrieve(monthlyId,{expand:['product']}),stripe.prices.retrieve(legacyAnnualId,{expand:['product']}),stripe.prices.retrieve(standardAnnualId,{expand:['product']})]);
  assert.equal(validMembershipPrice(monthlyPrice,'monthly',process.env,now*1000),true);assert.equal(validMembershipPrice(legacyAnnualPrice,'annual',process.env,now*1000),true);assert.equal(validMembershipPrice(standardAnnualPrice,'annual',process.env,futureAnnual*1000),true);
  assert.notEqual(idOf(monthlyPrice.product),idOf(legacyAnnualPrice.product));assert.equal(legacyAnnualPrice.unit_amount,14900);
  const monthlyCoupon=await stripe.coupons.retrieve(monthlyMembershipPromotion.couponId);assert.ok(!monthlyCoupon.deleted);assert.equal(monthlyCoupon.livemode,false);assert.equal(monthlyCoupon.amount_off,400);assert.equal(monthlyCoupon.duration,'once');
  const annualOffer=await ensureCampaignCoupon(stripe,legacyAnnualPrice,false,now*1000);
  mark('configured-test-prices',{monthlyRecurringCents:1999,legacyAnnualRecurringCents:14900,newAnnualRecurringCents:14999,monthlyIntroCents:1599,monthlyProductIsolated:true});

  const clock=await createClock('monthly'),customer=await createCustomer(clock,'monthly','pm_card_visa');
  const card=bagCards[0];assert.ok(card);const slugs=[card.slug],totals=bagTotals(slugs),discountCents=cardOfferDiscount(totals.memberCents,{percentBps:1000,capCents:2000});
  const cardOffer:CardOfferQuote={kind:'cards',code:'FIRSTCARD',discountCents,subtotalCents:totals.memberCents,totalCents:totals.memberCents-discountCents,percentBps:1000,capCents:2000,revision:1,firstOrderOnly:true};
  for(const scenario of [
   {name:'monthly-membership',plan:'monthly' as const,slugs:[] as string[],memberCents:1599,cardCents:0},
   {name:'monthly-firstcard',plan:'monthly' as const,slugs,memberCents:1599,cardCents:totals.memberCents-discountCents,cardOffer},
   {name:'annual-slab10-firstcard',plan:'annual' as const,slugs,memberCents:8900,cardCents:totals.memberCents-discountCents,cardOffer,membershipOffer:annualOffer},
  ]){
   const params=bagCheckoutParams({plan:scenario.plan,quoteAt:now*1000,slugs:scenario.slugs,membership:true,priceId:scenario.plan==='monthly'?monthlyId:legacyAnnualId,origin:'https://www.slabsupply.co',userId:qaUser,customerId:customer.id,reservationId:randomUUID(),expiresAt:Math.floor(Date.now()/1000)+35*60,...('cardOffer' in scenario?{cardOffer:scenario.cardOffer}:{}),...('membershipOffer' in scenario?{membershipOffer:scenario.membershipOffer}:{})});
   params.metadata={...params.metadata,qa:'true',qa_run:runId};if(params.subscription_data)params.subscription_data.metadata={...params.subscription_data.metadata,qa:'true',qa_run:runId};
   // Stripe keeps auto-generated Checkout assets; tag our isolated QA artifacts for audit.
   for(const line of params.line_items||[]){if(line.price_data?.product_data)line.price_data.product_data.metadata={...line.price_data.product_data.metadata,qa:'true',qa_run:runId};}
   const session=await stripe.checkout.sessions.create(params,{idempotencyKey:`ssc-qa-${runId}-hosted-${scenario.name}`});sessionIds.push(session.id);
   assert.equal(session.livemode,false);assert.equal(session.status,'open');assert.equal(session.mode,'subscription');assert.equal(session.currency,'usd');assert.equal(session.amount_total,scenario.memberCents+scenario.cardCents);
   const lines=await stripe.checkout.sessions.listLineItems(session.id,{limit:100,expand:['data.price.product']});const recurring=lines.data.filter(line=>line.price?.recurring);assert.equal(recurring.length,1);assert.equal(recurring[0].price?.id,scenario.plan==='monthly'?monthlyId:legacyAnnualId);assert.equal(recurring[0].quantity,1);
   const oneTime=lines.data.filter(line=>!line.price?.recurring);assert.equal(oneTime.length,scenario.slugs.length);assert.equal(oneTime.reduce((sum,line)=>sum+line.amount_total,0),scenario.cardCents);
   for(const line of oneTime){if(line.price){inlinePrices.add(line.price.id);const product=line.price.product;if(product&&typeof product==='object'&&!product.deleted&&product.metadata.qa_run===runId)inlineProducts.add(product.id);}}
   const expired=await stripe.checkout.sessions.expire(session.id);assert.equal(expired.status,'expired');
   mark(`hosted-${scenario.name}`,{membershipCents:scenario.memberCents,cardCents:scenario.cardCents,totalCents:session.amount_total,recurringLines:1,oneTimeLines:oneTime.length,expired:true});
  }

  output({stage:'creating-paid-test-subscription',plan:'monthly'});
  let monthly=await stripe.subscriptions.create({customer:customer.id,items:[{price:monthlyId}],discounts:[{coupon:monthlyMembershipPromotion.couponId}],metadata:metadata('monthly',now,monthlyId),payment_behavior:'error_if_incomplete',payment_settings:{payment_method_types:['card']},expand:['latest_invoice']},{idempotencyKey:`ssc-qa-${runId}-monthly-subscription`});
  const first=await invoiceFor(monthly);assert.equal(first.status,'paid');assert.equal(first.amount_paid,1599);assert.equal(monthly.status,'active');assert.equal(verifiedMembershipItem(monthly)?.plan,'monthly');assert.equal(isOwnedTestMembership(monthly,qaUser),true);const firstPeriod=membershipPeriod(monthly);assert.ok(firstPeriod.renewsAt);
  mark('monthly-first-invoice-and-access',{invoiceCents:first.amount_paid,recurringCents:verifiedMembershipItem(monthly)?.recurringCents,active:true,renewsAt:firstPeriod.renewsAt});

  await advance(clock.id,firstPeriod.renewsAt!,'monthly-renewal');
  let renewed=await stripe.subscriptions.retrieve(monthly.id);let renewal=await invoiceFor(renewed);
  if(renewal.id===first.id||renewal.status!=='paid'){
   const currentClock=await stripe.testHelpers.testClocks.retrieve(clock.id);await advance(clock.id,currentClock.frozen_time+3601,'monthly-invoice-finalization');renewed=await stripe.subscriptions.retrieve(monthly.id);renewal=await invoiceFor(renewed);
  }
  assert.notEqual(renewal.id,first.id);renewal=await waitInvoicePaid(renewal.id,1999);assert.equal(renewal.billing_reason,'subscription_cycle');assert.equal(renewed.status,'active');assert.equal(isOwnedTestMembership(renewed,qaUser),true);
  mark('monthly-renewal',{invoiceCents:renewal.amount_paid,billingReason:renewal.billing_reason,active:true});
  monthly=await stripe.subscriptions.update(monthly.id,{cancel_at_period_end:true},{idempotencyKey:`ssc-qa-${runId}-monthly-end-period-cancel`});const cancelPeriod=membershipPeriod(monthly);assert.equal(monthly.status,'active');assert.equal(cancelPeriod.renewsAt,null);assert.ok(cancelPeriod.activeUntil);assert.equal(isOwnedTestMembership(monthly,qaUser),true);
  await advance(clock.id,cancelPeriod.activeUntil!+1,'monthly-end-period-cancellation');monthly=await stripe.subscriptions.retrieve(monthly.id);assert.equal(monthly.status,'canceled');assert.equal(isOwnedTestMembership(monthly,qaUser),false);
  const invoices=(await stripe.invoices.list({customer:customer.id,subscription:monthly.id,limit:100})).data;assert.equal(invoices.filter(invoice=>invoice.status==='paid').length,2);
  mark('monthly-end-period-cancellation',{accessBeforeEnd:true,accessAfterEnd:false,subscriptionStatus:monthly.status,paidInvoiceCount:2});

  const failureClock=await createClock('payment-failure'),failureCustomer=await createCustomer(failureClock,'payment-failure','pm_card_chargeCustomerFail');
  let failed=await stripe.subscriptions.create({customer:failureCustomer.id,items:[{price:monthlyId}],discounts:[{coupon:monthlyMembershipPromotion.couponId}],metadata:metadata('monthly',now,monthlyId),payment_behavior:'allow_incomplete',payment_settings:{payment_method_types:['card']},expand:['latest_invoice']},{idempotencyKey:`ssc-qa-${runId}-failed-subscription`});
  let failedInvoice=await invoiceFor(failed);assert.equal(failed.status,'incomplete');assert.notEqual(failedInvoice.status,'paid');assert.equal(failedInvoice.amount_paid,0);assert.equal(isOwnedTestMembership(failed,qaUser),false);
  mark('monthly-first-payment-failure',{subscriptionStatus:failed.status,amountPaidCents:failedInvoice.amount_paid,access:false});
  const visa=await ensureTestVisa(failureCustomer.id,'failure-retry');failed=await stripe.subscriptions.update(failed.id,{default_payment_method:visa});await stripe.invoices.pay(failedInvoice.id,{payment_method:visa},{idempotencyKey:`ssc-qa-${runId}-pay-retry`});failedInvoice=await waitInvoicePaid(failedInvoice.id,1599);failed=await stripe.subscriptions.retrieve(failed.id);assert.equal(failed.status,'active');assert.equal(isOwnedTestMembership(failed,qaUser),true);
  mark('monthly-failed-payment-retry',{invoiceCents:failedInvoice.amount_paid,subscriptionStatus:failed.status,access:true});

  const annualClock=await createClock('standard-annual',futureAnnual),annualCustomer=await createCustomer(annualClock,'standard-annual','pm_card_visa');
  const annual=await stripe.subscriptions.create({customer:annualCustomer.id,items:[{price:standardAnnualId}],metadata:metadata('annual',futureAnnual,standardAnnualId),payment_behavior:'error_if_incomplete',payment_settings:{payment_method_types:['card']},expand:['latest_invoice']},{idempotencyKey:`ssc-qa-${runId}-annual-subscription`});
  const annualInvoice=await invoiceFor(annual);assert.equal(annualInvoice.status,'paid');assert.equal(annualInvoice.amount_paid,14999);assert.equal(verifiedMembershipItem(annual)?.plan,'annual');assert.equal(isOwnedTestMembership(annual,qaUser),true);assert.equal((await stripe.prices.retrieve(legacyAnnualId)).unit_amount,14900);
  mark('standard-annual-and-legacy-preservation',{newAnnualInvoiceCents:annualInvoice.amount_paid,legacyAnnualPriceCents:14900,annualAccess:true});
 }catch(error){failure=error;output({stage:'probe-failed',message:safeError(error)});}
 finally{
  output({stage:'cleanup-start'});
  for(const id of sessionIds){try{const session=await stripe.checkout.sessions.retrieve(id);if(session.status==='open')await stripe.checkout.sessions.expire(id);}catch(error){cleanupErrors.push(safeError(error));}}
  for(const customer of customerIds){try{for await(const session of stripe.checkout.sessions.list({customer,status:'open',limit:100}))await stripe.checkout.sessions.expire(session.id);}catch(error){cleanupErrors.push(safeError(error));}}
  let clocksDeleted=0,productsTagged=0;
  for(const id of clockIds){try{const clock=await stripe.testHelpers.testClocks.del(id);assert.equal(clock.deleted,true);clocksDeleted++;}catch(error){cleanupErrors.push(safeError(error));}}
  // Checkout-created products/prices are immutable Stripe audit artifacts, not reusable catalog inventory.
  // Their sessions are expired above; Stripe permits metadata cleanup markers on their products only.
  for(const id of inlineProducts){try{const product=await stripe.products.retrieve(id);assert.ok(!product.deleted&&product.metadata.qa_run===runId);await stripe.products.update(id,{metadata:{qa:'true',qa_run:runId,qa_cleanup:'session_expired'}});productsTagged++;}catch(error){cleanupErrors.push(safeError(error));}}
  for(const id of customerIds){try{const customer=await stripe.customers.retrieve(id);assert.equal(customer.deleted,true);}catch(error){cleanupErrors.push(safeError(error));}}
  mark('qa-cleanup',{testClocksDeleted:clocksDeleted,testCustomersRemovedWithClocks:customerIds.length,hostedSessionsExpired:sessionIds.length,stripeImmutableInlinePrices:inlinePrices.size,qaInlineProductsMarkedSessionExpired:productsTagged,errors:cleanupErrors});
 }
 const result={pass:!failure&&!cleanupErrors.length,mode:'test',runId,checks,webhookDeliveryVerified:false,liveCharges:0,...(failure?{error:safeError(failure)}:{})};output({stage:'result',...result});if(!result.pass)process.exitCode=1;
}
if(enabled)void main().catch(error=>{output({stage:'fatal',pass:false,error:safeError(error),liveCharges:0});process.exitCode=1;});
