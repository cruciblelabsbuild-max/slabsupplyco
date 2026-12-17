import {isMembershipMetadata,membershipMetadataPlan} from './membership-plan';
import {validReferralOffer} from './referral-offer';
import {ensureAffiliates} from './affiliates';
import {isAffiliateCode} from './affiliate-input';
import {randomBytes} from 'node:crypto';
import type Stripe from 'stripe';
import {inventoryDb} from './inventory-db';
import {ensureCredit} from './store-credit';
import {matchesStripeMode,matchesStripePhase,stripePriceId} from './stripe-mode';
import {getStripe} from './stripe';
import {membershipForUser} from './member-subscription';
export const normalizeReferral=(value:unknown)=>typeof value==='string'?value.trim().toUpperCase():'';
export async function memberReferral(userId:string){
 if((await membershipForUser(userId)).state!=='active-test')throw Error('An active membership is required.');await ensureCredit();const db=inventoryDb();
 await db`INSERT INTO ssc_referral_codes(user_id,code) VALUES(${userId},${'SLAB-'+randomBytes(6).toString('hex').toUpperCase()}) ON CONFLICT(user_id) DO NOTHING`;
 const row=(await db`SELECT code,(SELECT count(*)::int FROM ssc_referral_rewards WHERE referrer_id=${userId} AND reversed_at IS NULL) AS referrals FROM ssc_referral_codes WHERE user_id=${userId}`)[0];return {code:String(row.code),referrals:Number(row.referrals)};
}
export async function validatedReferral(value:unknown,invitee:string){
 const code=normalizeReferral(value);if(!code)return undefined;if(!/^SLAB-[A-F0-9]{12}$/.test(code)&&!isAffiliateCode(code))throw Error('Check the referral code and try again.');
 await ensureAffiliates();const db=inventoryDb();
 if(isAffiliateCode(code)){const affiliate=(await db`SELECT code FROM ssc_affiliate_codes WHERE code=${code} AND active`)[0];if(!affiliate)throw Error('This referral code is not available.');if((await db`SELECT invitee_id FROM ssc_referral_rewards WHERE invitee_id=${invitee} UNION ALL SELECT invitee_id FROM ssc_affiliate_commissions WHERE invitee_id=${invitee}`).length)throw Error('A referral has already been applied to this account.');return code;}
 const row=(await db`SELECT user_id FROM ssc_referral_codes WHERE code=${code}`)[0];
 if(!row||row.user_id===invitee||(await membershipForUser(row.user_id)).state!=='active-test')throw Error('This referral code is not available.');
 if((await db`SELECT invitee_id FROM ssc_referral_rewards WHERE invitee_id=${invitee} UNION ALL SELECT invitee_id FROM ssc_affiliate_commissions WHERE invitee_id=${invitee}`).length)throw Error('A referral has already been applied to this account.');return code;
}
export async function awardReferral(invoiceId:string,stripe=getStripe(),persist=saveReferralReward){
 const invoice=await stripe.invoices.retrieve(invoiceId),detail=invoice.parent?.subscription_details;
 if(!matchesStripeMode(invoice)||invoice.status!=='paid'||invoice.amount_paid<1||invoice.billing_reason!=='subscription_create'||!detail?.subscription)return;
 const sub=await stripe.subscriptions.retrieve(typeof detail.subscription==='string'?detail.subscription:detail.subscription.id),meta=sub.metadata;
 if(!matchesStripeMode(sub)||!matchesStripePhase(meta.phase)||sub.status!=='active'||membershipMetadataPlan(meta)!=='annual'||!meta.clerk_user_id||(!/^SLAB-[A-F0-9]{12}$/.test(meta.referral_code||'')&&!isAffiliateCode(meta.referral_code||'')))return;
 const configuredPrices=[stripePriceId(),process.env[(process.env.STRIPE_MODE==='live'?'STRIPE_LIVE_':'STRIPE_')+'STANDARD_ANNUAL_PRICE_ID']];
 const annual=sub.items.data.find(item=>configuredPrices.includes(item.price.id)&&item.price.recurring?.interval==='year'&&[14900,14999].includes(item.price.unit_amount||0));if(!annual)return;
 const customerId=typeof invoice.customer==='string'?invoice.customer:invoice.customer?.id;if(!customerId||customerId!==(typeof sub.customer==='string'?sub.customer:sub.customer.id))return;const customer=await stripe.customers.retrieve(customerId);if(customer.deleted||!matchesStripeMode(customer)||customer.metadata.clerk_user_id!==meta.clerk_user_id)return;
 const membershipCents=Number(meta.initial_membership_cents);
 const expectedMembership=meta.referral_discount_cents?(isAffiliateCode(meta.referral_code)&&validReferralOffer(meta)?Number(meta.membership_cents)-Number(meta.membership_discount_cents):null):[9900,14900,14999].includes(membershipCents)?membershipCents:null;
 if(!Number.isSafeInteger(membershipCents)||membershipCents!==expectedMembership||invoice.amount_paid<membershipCents||invoice.currency!=='usd')return;
 // An earlier paid membership is never a new referral, even after cancellation.
 for await(const prior of stripe.invoices.list({customer:typeof invoice.customer==='string'?invoice.customer:invoice.customer!.id,status:'paid',limit:100}))if(prior.id!==invoice.id&&prior.created<=invoice.created&&prior.amount_paid>0&&isMembershipMetadata(prior.parent?.subscription_details?.metadata))return;
 const payments=await stripe.invoicePayments.list({invoice:invoice.id,status:'paid',limit:100});const intent=payments.data.find(p=>p.payment.type==='payment_intent')?.payment.payment_intent;
 if(!intent)return;const payment=await stripe.paymentIntents.retrieve(typeof intent==='string'?intent:intent.id,{expand:['latest_charge']});
 const charge=payment.latest_charge&&typeof payment.latest_charge==='object'?payment.latest_charge:null;
 if(!charge||!matchesStripeMode(charge)||(typeof charge.customer==='string'?charge.customer:charge.customer?.id)!==customerId||!charge.paid||charge.disputed||charge.amount_refunded>invoice.amount_paid-membershipCents)return;
 await persist({invitee:meta.clerk_user_id,code:meta.referral_code,invoiceId:invoice.id,subscriptionId:sub.id,chargeId:charge.id,paidCents:invoice.amount_paid,membershipCents});
}
async function saveReferralReward(input:Parameters<typeof referralRewardQueries>[0]){await ensureAffiliates();await inventoryDb().transaction(isAffiliateCode(input.code)?affiliateRewardQueries(input):referralRewardQueries(input));}
export function referralRewardQueries(input:{invitee:string;code:string;invoiceId:string;subscriptionId:string;chargeId:string;paidCents:number;membershipCents:number}){
 const db=inventoryDb();return [
  db`SELECT pg_advisory_xact_lock(hashtextextended(${'referral:'+input.invitee},0))`,
  db`INSERT INTO ssc_referral_rewards(invitee_id,referrer_id,code,invoice_id,subscription_id,charge_id,paid_cents,membership_cents) SELECT ${input.invitee},user_id,code,${input.invoiceId},${input.subscriptionId},${input.chargeId},${input.paidCents},${input.membershipCents} FROM ssc_referral_codes WHERE code=${input.code} AND user_id<>${input.invitee} AND NOT EXISTS(SELECT 1 FROM ssc_affiliate_commissions WHERE invitee_id=${input.invitee}) ON CONFLICT DO NOTHING`,
  db`INSERT INTO ssc_wallet_entries(id,user_id,amount_cents,reason,source_id) SELECT 'referral:'||invoice_id,referrer_id,amount_cents,'referral',invoice_id FROM ssc_referral_rewards WHERE invitee_id=${input.invitee} AND invoice_id=${input.invoiceId} AND reversed_at IS NULL ON CONFLICT DO NOTHING`,
 ];
}

export async function reverseReferral(charge:Stripe.Charge){
 if(!matchesStripeMode(charge))return;await ensureAffiliates();await inventoryDb().transaction([...affiliateReversalQueries(charge),...referralReversalQueries(charge)]);
}
export function referralReversalQueries(charge:Pick<Stripe.Charge,'id'|'disputed'|'amount_refunded'>){const db=inventoryDb();return [
  db`UPDATE ssc_referral_rewards SET reversed_at=coalesce(reversed_at,now()) WHERE charge_id=${charge.id} AND (${charge.disputed} OR ${charge.amount_refunded}>paid_cents-membership_cents)`,
  db`INSERT INTO ssc_wallet_entries(id,user_id,amount_cents,reason,source_id) SELECT 'referral-reversal:'||invoice_id,referrer_id,-amount_cents,'referral_reversal',invoice_id FROM ssc_referral_rewards WHERE charge_id=${charge.id} AND reversed_at IS NOT NULL ON CONFLICT DO NOTHING`,
 ];
}
export async function referralBillingEvent(event:Stripe.Event){
 if(!matchesStripeMode(event))return;const stripe=getStripe();
 if(event.type==='checkout.session.completed'||event.type==='checkout.session.async_payment_succeeded'){const session=await stripe.checkout.sessions.retrieve((event.data.object as Stripe.Checkout.Session).id);if(matchesStripeMode(session)&&session.payment_status==='paid'&&session.invoice)await awardReferral(typeof session.invoice==='string'?session.invoice:session.invoice.id,stripe);}
 if(event.type==='invoice.paid')await awardReferral((event.data.object as Stripe.Invoice).id,stripe);
 if(event.type==='charge.refunded')await reverseReferral(await stripe.charges.retrieve((event.data.object as Stripe.Charge).id));
 if(event.type==='charge.dispute.created'){const d=event.data.object as Stripe.Dispute;await reverseReferral(await stripe.charges.retrieve(typeof d.charge==='string'?d.charge:d.charge.id));}
}

export function affiliateRewardQueries(input:Parameters<typeof referralRewardQueries>[0]){const db=inventoryDb();return [
 db`SELECT pg_advisory_xact_lock(hashtextextended(${'referral:'+input.invitee},0))`,
 db`INSERT INTO ssc_affiliate_commissions(invitee_id,code,affiliate_id,invoice_id,subscription_id,charge_id,paid_cents,membership_cents,amount_cents) SELECT ${input.invitee},c.code,a.id,${input.invoiceId},${input.subscriptionId},${input.chargeId},${input.paidCents},${input.membershipCents},a.commission_cents FROM ssc_affiliate_codes c JOIN ssc_affiliates a ON a.id=c.affiliate_id WHERE c.code=${input.code} AND NOT EXISTS(SELECT 1 FROM ssc_referral_rewards WHERE invitee_id=${input.invitee}) ON CONFLICT DO NOTHING`,
 ];}

export function affiliateReversalQueries(charge:Pick<Stripe.Charge,'id'|'disputed'|'amount_refunded'>){const db=inventoryDb();return [
 db`SELECT pg_advisory_xact_lock(hashtextextended('affiliate-payment:'||affiliate_id::text,0)) FROM ssc_affiliate_commissions WHERE charge_id=${charge.id} ORDER BY affiliate_id`,
 db`UPDATE ssc_affiliate_commissions SET reversed_at=coalesce(reversed_at,now()) WHERE charge_id=${charge.id} AND (${charge.disputed} OR ${charge.amount_refunded}>paid_cents-membership_cents)`,
 ];}
