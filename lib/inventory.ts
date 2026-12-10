import {reusableIncompleteCampaign} from './membership-campaign-reuse';
import {assertCampaignSelection,MembershipOfferError,currentMembershipTerms} from './membership-campaign-core';
import {assertFirstPaidMembership,ensureCampaignCoupon,ensureMembershipCampaign,campaignCheckoutFailure} from './membership-campaign';
import {publicPriceChecks} from "./price-checks";
import {cardDiscountPlan} from "./price-check-core";
import {ensureCardOffers,quoteCardOffer,cardOfferFailure} from "./card-offers";
import {ensurePurchaseLimits} from "./purchase-limits";
import {validCheckoutText} from "./checkout-text";
import {assertGrailPurchase} from './grail-purchase';
import {affiliateMembershipOffer} from './affiliate-discounts';
import {ensureCredit,storeCreditBalance,creditPayment} from "./store-credit";
import {matchesStripeMode,stripeMode} from "./stripe-mode";
import {refundConflictingCards} from "./checkout-conflict";
import {catalogSnapshot} from "./inventory-catalog";
import {verifyMembershipOffer,paidMembershipCents} from "./membership-offer";
import {annualMembership} from "./membership-plan";
import {randomUUID,createHash} from "node:crypto";
import type Stripe from "stripe";
import {inventoryDb,type InventoryCheckout} from "./inventory-db";
import {getStripe} from "./stripe";
import {pricingSnapshot} from "./card-pricing-store";
import {bagTotals} from "./bag";
import {bagCheckoutParams,checkoutUrl,type BagCheckoutInput} from "./bag-checkout";
import {validAnnualPrice} from "./billing-config";
import {blocksNewMembership} from "./member-billing";
export type StockStatus="available"|"reserved"|"sold"|"withdrawn";
export type StockRecord={slug:string;status:StockStatus;inAnotherBag:boolean};
export async function reservationById(id:string){
 await ensureCredit();const rows=await inventoryDb()`SELECT * FROM ssc_checkouts WHERE id=${id}::uuid`;
 return rows[0] as InventoryCheckout|undefined;
}
export async function reconcileCheckout(session:Stripe.Checkout.Session){
 const id=session.metadata?.reservation_id;
 if(!id||!/^[-0-9a-f]{36}$/.test(id)||!matchesStripeMode(session))return;
 const checkout=await reservationById(id);if(!checkout)return;
 if(checkout.user_id!==session.metadata?.clerk_user_id||session.client_reference_id!==checkout.user_id||session.customer!==checkout.payload.customer)throw new Error("Checkout identity mismatch.");
 if(checkout.session_id&&checkout.session_id!==session.id)throw new Error("Checkout session mismatch.");
 const db=inventoryDb();
 if(session.status==="complete"&&session.payment_status==="paid"){
  const expected=Number(checkout.payload.metadata?.card_cents)+Number(checkout.payload.metadata?.membership_cents);
  if(session.amount_subtotal!==expected-Number(checkout.payload.metadata?.credit_cents||0)||session.currency!=="usd"||paidMembershipCents(session)!==Number(checkout.payload.metadata?.membership_cents)-Number(checkout.payload.metadata?.membership_discount_cents||0))throw new Error("Checkout amount mismatch.");
  const campaign=checkout.payload.metadata?.membership_campaign_code==='SLAB10';
  if(campaign)await ensureMembershipCampaign();
  const settled=campaign?await db`SELECT ssc_settle_membership_campaign_paid(${id}::uuid,${session.id}) AS status`:await db`SELECT ssc_settle_credit_paid(${id}::uuid,${session.id},true) AS status`;
  if(settled[0].status==="conflict"){
   try{
    const prior=await db`SELECT refund_id FROM ssc_checkout_conflicts WHERE checkout_id=${id}::uuid`;
    const refund=await refundConflictingCards(getStripe(),session,id,Number(checkout.payload.metadata?.card_cents)-Number(checkout.payload.metadata?.credit_cents||0),prior[0]?.refund_id);
    await db.transaction([
     db`UPDATE ssc_checkout_conflicts SET refund_id=coalesce(${refund.id},refund_id),refund_status=${refund.status},last_error=NULL,updated_at=now() WHERE checkout_id=${id}::uuid`,
     db`UPDATE ssc_checkouts SET status='refunded' WHERE id=${id}::uuid AND status='conflict' AND ${refund.status}='succeeded'`,
    ]);
   }catch(error){await db`UPDATE ssc_checkout_conflicts SET last_error=${error instanceof Error?error.message:"Refund requires review"},updated_at=now() WHERE checkout_id=${id}::uuid`;throw error;}
  }
 }else if(session.status==="expired")await db`SELECT ssc_settle_credit_paid(${id}::uuid,${session.id},false)`;
 else await db`UPDATE ssc_checkouts SET session_id=${session.id},status='open' WHERE id=${id}::uuid AND status IN ('creating','open')`;
}
async function findSession(stripe:Stripe,checkout:InventoryCheckout){
 if(checkout.session_id)return stripe.checkout.sessions.retrieve(checkout.session_id);
 for await(const session of stripe.checkout.sessions.list({customer:String(checkout.payload.customer),limit:100})){
  if(session.metadata?.reservation_id===checkout.id)return session;
 }
 return null;
}
export async function syncPendingInventory(){
 await ensureCredit();const db=inventoryDb();
 const pending=await db`SELECT c.* FROM ssc_checkouts c LEFT JOIN ssc_checkout_conflicts f ON f.checkout_id=c.id WHERE c.status IN ('creating','open','conflict') ORDER BY coalesce(f.updated_at,c.created_at) LIMIT 30` as InventoryCheckout[];
 if(!pending.length)return;
 const stripe=getStripe();
 const results=await Promise.allSettled(pending.map(async checkout=>{
  const session=await findSession(stripe,checkout);
  if(session){await reconcileCheckout(session);return;}
  // A lost create response never frees stock while its fixed Stripe expiry can
  // still be payable. Reuse the original request and idempotency key to recover.
  if(Number(checkout.expires_at)>Date.now()/1000+30*60){
   const recovered=await stripe.checkout.sessions.create(validCheckoutText(checkout.payload),{idempotencyKey:`bag-${checkout.id}`});
   await reconcileCheckout(recovered);
  }else if(Date.now()/1000>Number(checkout.expires_at)+300){
   // No session exists for this reservation, and its immutable expires_at is
   // already in the past. No delayed create can produce a payable checkout.
   await db`SELECT ssc_settle_credit_paid(${checkout.id}::uuid,${`uncreated_${checkout.id}`},false)`;
  }
 }));
 for(let i=0;i<results.length;i++){const result=results[i];if(result.status==="rejected"&&pending[i].status!=="conflict")throw result.reason;}
}
export async function inventorySnapshot(bagId?:string):Promise<StockRecord[]>{
 await syncPendingInventory();
 const rows=await inventoryDb()`SELECT i.slug,i.status,EXISTS(SELECT 1 FROM ssc_bag_presence p WHERE p.slug=i.slug AND p.expires_at>now() AND p.bag_id<>${bagId||"00000000-0000-0000-0000-000000000000"}::uuid) AS "inAnotherBag" FROM ssc_inventory i`;
 return rows as StockRecord[];
}
export async function cancelReservation(id:string,userId:string){
 const checkout=await reservationById(id);
 if(!checkout||checkout.user_id!==userId)throw new Error("Checkout not found.");
 if(["released","paid","conflict","refunded"].includes(checkout.status))return checkout.status;
 const stripe=getStripe();let session=await findSession(stripe,checkout);
 if(!session)throw new Error("Your checkout is still being prepared. Please try again shortly.");
 if(session.status==="open"){
  try{session=await stripe.checkout.sessions.expire(session.id);}catch{session=await stripe.checkout.sessions.retrieve(session.id);}
 }
 await reconcileCheckout(session);
 return session.status==="complete"&&session.payment_status==="paid"?"paid":session.status==="expired"?"released":"pending";
}
export async function managedCheckout(input:Omit<BagCheckoutInput,"reservationId"|"expiresAt"|"prices"|"creditCents"|"membershipOffer"|"cardOffer"|"priceChecks">&{priceCheckSession?:string|null;expectedCardCents?:number;useCredit?:boolean;cardOfferCode?:string;offerCode?:string;expectedMembershipCents?:unknown;membershipTermsVersion?:unknown},onCreated?:(session:import("stripe").default.Checkout.Session)=>Promise<void>){
 const campaign=assertCampaignSelection(input);
 if(campaign&&!input.membership)throw new MembershipOfferError('SLAB10 applies only to a first paid annual membership. Card prices are unchanged.');
 await ensurePurchaseLimits();
 await assertGrailPurchase(input.slugs,(await catalogSnapshot()).units,input.userId);
 await ensureCredit();await syncPendingInventory();const db=inventoryDb(),stripe=getStripe();let membershipOffer:Record<string,string>|undefined;let blockingSubscriptions:Stripe.Subscription[]=[];
 if(input.membership){
  const price=await stripe.prices.retrieve(input.priceId);
  if(!matchesStripeMode(price)||!validAnnualPrice(price))throw new Error("Annual membership price is unavailable.");
  await verifyMembershipOffer(stripe,price);
  if(campaign){await assertFirstPaidMembership(input.userId,stripe,input.customerId);membershipOffer=await ensureCampaignCoupon(stripe,price);}
  else membershipOffer=await affiliateMembershipOffer(input.referralCode,price,stripe);
  const quotedCents=membershipOffer?Number(membershipOffer.membership_cents)-Number(membershipOffer.membership_discount_cents):annualMembership.amountCents;
  if(input.expectedMembershipCents!==undefined&&input.expectedMembershipCents!==quotedCents||input.membershipTermsVersion!==undefined&&input.membershipTermsVersion!==(campaign?.termsVersion||currentMembershipTerms()))throw new MembershipOfferError('Your membership price or terms changed. Review them before continuing.');
  const subscriptions=await stripe.subscriptions.list({customer:input.customerId,status:"all",limit:100});
  blockingSubscriptions=subscriptions.data.filter(s=>blocksNewMembership(s.status));
  if(blockingSubscriptions.length&&(!campaign||blockingSubscriptions.length!==1||blockingSubscriptions[0].status!=="incomplete"))throw new Error("Your membership needs attention. Manage billing from your profile.");
  // Retire legacy checkout links so they cannot create another membership.
  if(!blockingSubscriptions.length)for await(const session of stripe.checkout.sessions.list({customer:input.customerId,status:"open",limit:100})){
   if(session.metadata?.membership==="founding-annual"&&!session.metadata.reservation_id)await stripe.checkout.sessions.expire(session.id);
  }
 }
 const prices=await pricingSnapshot();
 const selection=(await catalogSnapshot()).units;const totals=bagTotals(input.slugs,prices,selection);
 const prior=await db`SELECT * FROM ssc_checkouts WHERE user_id=${input.userId} AND status IN ('creating','open')` as InventoryCheckout[];
 let cardOffer;
 if(input.cardOfferCode){await ensureCardOffers();cardOffer=await quoteCardOffer(input.cardOfferCode,input.userId,totals.memberCents,prior[0]?.id);if(!cardOffer)throw Error("This card code is not available.");}
 const plan=cardDiscountPlan(totals.cards,(await publicPriceChecks(input.priceCheckSession||null)).offers,cardOffer);cardOffer=plan.promo;
 const netCardCents=plan.totalCents;
 if(input.expectedCardCents!==undefined&&input.expectedCardCents!==netCardCents)throw Error("Your card price changed. Review your bag before payment.");
 const creditCents=!input.membership&&input.useCredit?creditPayment(netCardCents,await storeCreditBalance(input.userId,prior[0]?.id)).creditCents:0;
 if(creditCents===netCardCents&&netCardCents>0)throw Error("Use the credit checkout to complete this order.");
 const hash=createHash("sha256").update(JSON.stringify([input.slugs.slice().sort(),input.membership,input.priceId,input.origin,input.membership?annualMembership.termsVersion:null,totals.memberCents,totals.retailCents,creditCents,input.referralCode||null,membershipOffer||null,cardOffer||null,plan.priceChecks])).digest("hex");
 if(blockingSubscriptions.length){
  const existing=prior.find(checkout=>checkout.cart_hash===hash);
  const session=existing?.session_id?await stripe.checkout.sessions.retrieve(existing.session_id):null;
  if(!session||!reusableIncompleteCampaign({checkout:existing,session,subscriptions:blockingSubscriptions,userId:input.userId,customerId:input.customerId,hash,priceId:input.priceId,phase:stripeMode()}))throw new Error("Your membership needs attention. Manage billing from your profile.");
  await reconcileCheckout(session);if(onCreated)await onCreated(session);return checkoutUrl(session);
 }
 if(prior[0]&&prior[0].cart_hash!==hash){
  const state=await cancelReservation(prior[0].id,input.userId);
  if(state!=="released")throw new Error("Your previous checkout has not been canceled. Please check Orders before trying again.");
 }
 const id=randomUUID(),expiresAt=Math.floor(Date.now()/1000)+35*60;
 const payload=bagCheckoutParams({...input,membershipOffer,priceChecks:plan.priceChecks,cardOffer:cardOffer||undefined,creditCents,prices,selection,reservationId:id,expiresAt});
 let checkout:InventoryCheckout;
 try{
  const rows=campaign?await db`SELECT ssc_begin_membership_campaign_checkout(${id}::uuid,${input.userId},${hash},${input.slugs.slice().sort()}::text[],${JSON.stringify(payload)}::jsonb,${expiresAt},${creditCents}) AS checkout`:cardOffer?await db`SELECT ssc_begin_card_offer_checkout(${id}::uuid,${input.userId},${hash},${input.slugs.slice().sort()}::text[],${JSON.stringify(payload)}::jsonb,${expiresAt},${creditCents}) AS checkout`:await db`SELECT ssc_begin_credit_checkout(${id}::uuid,${input.userId},${hash},${input.slugs.slice().sort()}::text[],${JSON.stringify(payload)}::jsonb,${expiresAt},${creditCents}) AS checkout`;
  checkout=rows[0].checkout as InventoryCheckout;
 }catch(error){
  if(error instanceof Error&&error.message.includes("CARD_UNAVAILABLE"))throw new Error("One of these cards has sold or is unavailable. Please review your bag.");
  if(error instanceof Error&&error.message.includes("CHECKOUT_ALREADY_OPEN"))throw new Error("Another checkout is being prepared for your account. Please try again shortly.");throw campaignCheckoutFailure(cardOfferFailure(error));
 }
 const session=checkout.session_id?await stripe.checkout.sessions.retrieve(checkout.session_id):await stripe.checkout.sessions.create(validCheckoutText(checkout.payload),{idempotencyKey:`bag-${checkout.id}`});
 await reconcileCheckout(session);
 if(session.status!=="open")throw new Error("This checkout has ended. Please refresh your bag.");
 if(onCreated)await onCreated(session);
 return checkoutUrl(session);
}
