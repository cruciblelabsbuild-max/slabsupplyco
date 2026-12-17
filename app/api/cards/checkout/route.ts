import {parseMembershipPlan} from '../../../../lib/membership-plan';
import {publicFormBody,FormRequestError} from '../../../../lib/public-form-request';
import {MembershipOfferError,membershipOfferErrorBody,normalizeMembershipCampaign} from '../../../../lib/membership-campaign-core';
import {publicPriceChecks,priceCheckSession} from "../../../../lib/price-checks";
import {cardDiscountPlan} from "../../../../lib/price-check-core";
import {quoteCardOffer} from "../../../../lib/card-offers";
import {CardOfferError,cardOfferCodePattern} from "../../../../lib/card-offer-core";
import {observeCheckout,dispatchConversions} from "../../../../lib/meta/server";
import {purchaseLimitMessage} from '../../../../lib/purchase-limit-errors';
import {assertGrailPurchase} from '../../../../lib/grail-purchase';
import {clerkClient} from '@clerk/nextjs/server';
import {randomUUID} from 'node:crypto';
import {validatedReferral} from '../../../../lib/referrals';
import {storeCreditBalance,creditPayment} from '../../../../lib/store-credit';
import {getCreditOrder,validCreditOrderId,payCreditOrder} from '../../../../lib/credit-orders';
import {pricingSnapshot} from '../../../../lib/card-pricing-store';
import {bagTotals} from '../../../../lib/bag';
import {inventoryDb} from '../../../../lib/inventory-db';
import {cancelReservation} from '../../../../lib/inventory';
import {after} from 'next/server';
import {dispatchEmails} from '../../../../lib/email/dispatch';
import {catalogSnapshot} from "../../../../lib/inventory-catalog";
import { NextResponse } from "next/server";
import { billingConfig, checkoutOrigin } from "../../../../lib/billing-config";
import { getMember } from "../../../../lib/member-session";
import { membershipForUser } from "../../../../lib/member-subscription";
import { billingCustomer } from "../../../../lib/member-billing";
import {checkoutSlugs} from "../../../../lib/bag";
import {managedCheckout} from "../../../../lib/inventory";
import { getStripe } from "../../../../lib/stripe";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const config = billingConfig();
  if (!config.paymentReady) return NextResponse.json({ message: "Checkout is unavailable. Please try again." }, { status: 503 });
  const origin = checkoutOrigin(request.headers.get("origin"));
  if (!origin) return NextResponse.json({ message: "Start checkout from Slab Supply Co." }, { status: 403 });
  if (Number(request.headers.get("content-length") || 0) > 2000) return NextResponse.json({ message: "Request too large." }, { status: 413 });
  try {
    const body = await publicFormBody(request,2000);
    let slugs:string[];
    try{slugs=checkoutSlugs(body?.slugs??(body?.slug?[body.slug]:[]),(await catalogSnapshot()).units);}catch(error){return NextResponse.json({message:error instanceof Error?error.message:"Please check your bag."},{status:400});}
    const member = await getMember();
    if (!member) return NextResponse.json({ message: "Sign in to continue." }, { status: 401 });
    if (!member.email) return NextResponse.json({ message: "Verify your email to continue." }, { status: 403 });
    const membership = await membershipForUser(member.id);
    if (membership.state === "unavailable") return NextResponse.json({ message: "We couldn’t check your membership. Please try again." }, { status: 503 });
    const includeMembership = membership.state !== "active-test";
    const billingPlan=includeMembership?parseMembershipPlan(body?.plan):null;
    if(includeMembership&&!billingPlan)return NextResponse.json({code:'MEMBERSHIP_REQUIRED',message:'Choose Annual or Monthly membership before continuing.'},{status:400});
    if(includeMembership&&body?.acceptRenewal!==true)return NextResponse.json({message:'Confirm the membership renewal terms.'},{status:400});
    if(includeMembership&&(!Number.isSafeInteger(body.expectedMembershipCents)||typeof body.membershipTermsVersion!=='string'))return NextResponse.json({message:'Review the selected membership price and renewal terms before continuing.'},{status:400});
    const selectedConfig=billingPlan?billingConfig(process.env,billingPlan):config;
    if(includeMembership&&!selectedConfig.ready)return NextResponse.json({message:'Membership checkout is unavailable. Please try again.'},{status:503});
    await assertGrailPurchase(slugs,(await catalogSnapshot()).units,member.id);
    const offerCode=normalizeMembershipCampaign(body?.offerCode)||undefined;
    if(body?.offerCode!==undefined&&body?.offerCode!==null&&typeof body.offerCode!=='string')throw new MembershipOfferError('This membership offer is not available.');
    if(offerCode&&!includeMembership)throw new MembershipOfferError('SLAB10 applies only to a first paid annual membership. Card prices are unchanged.');
    const referralCode=includeMembership?await validatedReferral(body?.referralCode,member.id):undefined;
    const cardOfferCode=typeof body?.cardOfferCode==='string'?body.cardOfferCode.trim().toUpperCase():undefined;
    if(body?.cardOfferCode!==undefined&&(!cardOfferCode||!cardOfferCodePattern.test(cardOfferCode)))throw new CardOfferError('Enter a valid card code.');
    if(!includeMembership&&body?.useCredit!==false){
      if(typeof body?.requestId==='string'&&validCreditOrderId('credit_'+body.requestId)){
        const existing=await inventoryDb()`SELECT o.order_id,c.payload FROM ssc_credit_orders o JOIN ssc_checkouts c ON c.id=o.checkout_id WHERE o.order_id=${'credit_'+body.requestId} AND o.user_id=${member.id}`;
        if(existing.length){const {order}=await getCreditOrder(existing[0].order_id,member.id);if((existing[0].payload?.metadata?.requested_card_offer_code||existing[0].payload?.metadata?.card_offer_code||undefined)!==cardOfferCode||order.status!=='paid'||order.items?.length!==slugs.length||!order.items.every(item=>slugs.includes(item.slug)))throw Error('This order has already been placed. Check Orders before trying again.');return NextResponse.json({url:`${origin}/account/orders?session_id=${order.id}`},{headers:{'Cache-Control':'no-store'}});}
      }
    }
    const prior=(await inventoryDb()`SELECT id FROM ssc_checkouts WHERE user_id=${member.id} AND status IN ('creating','open') LIMIT 1`)[0]?.id;
    const totals=bagTotals(slugs,await pricingSnapshot(),(await catalogSnapshot()).units),gross=totals.memberCents;
    const cardOffer=cardOfferCode?await quoteCardOffer(cardOfferCode,member.id,gross,prior):undefined;
    if(cardOfferCode&&!cardOffer)throw new CardOfferError('This card code is not available.');
    const session=priceCheckSession(request),plan=cardDiscountPlan(totals.cards,(await publicPriceChecks(session)).offers,cardOffer);
    if(body?.expectedCardCents!==undefined&&(!Number.isSafeInteger(body.expectedCardCents)||body.expectedCardCents!==plan.totalCents))throw Error('Your card price changed. Review your bag before payment.');
    const expectedCardCents=plan.totalCents;
    const useCredit=!includeMembership&&body?.useCredit!==false;
    if(useCredit){
      const total=plan.totalCents;
      const payment=creditPayment(total,await storeCreditBalance(member.id));
      if(payment.creditCents===total){
        const pending=await inventoryDb()`SELECT id FROM ssc_checkouts WHERE user_id=${member.id} AND status IN ('creating','open')`;
        for(const row of pending)if(await cancelReservation(row.id,member.id)!=='released')throw Error('Check your previous checkout in Orders before trying again.');
        const user=await (await clerkClient()).users.getUser(member.id);
        const result=await payCreditOrder({userId:member.id,slugs,priceCheckSession:session,expectedCardCents,cardOfferCode,requestId:typeof body?.requestId==='string'?body.requestId:randomUUID(),profile:user.privateMetadata.memberProfile,name:member.name,email:member.email});
        after(dispatchEmails);return NextResponse.json({url:`${origin}/account/orders?session_id=${result.id}`},{headers:{'Cache-Control':'no-store'}});
      }
    }
    const stripe = getStripe();
    const customerId = await billingCustomer(stripe, { id: member.id, email: member.email },{useProfileAddress:true});
    let checkoutEventId:string|undefined;
    const url=await managedCheckout({slugs,membership:includeMembership,...(billingPlan?{plan:billingPlan}:{}),priceId:selectedConfig.priceId,origin,userId:member.id,customerId,referralCode,offerCode,expectedMembershipCents:body?.expectedMembershipCents,membershipTermsVersion:body?.membershipTermsVersion,useCredit,cardOfferCode,priceCheckSession:session,expectedCardCents},async session=>{checkoutEventId=await observeCheckout(request,session);});
    after(dispatchConversions);
    return NextResponse.json({ url,checkoutEventId }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if(error instanceof FormRequestError)return NextResponse.json({message:"Start checkout from Slab Supply Co. and try again."},{status:error.status,headers:{"Cache-Control":"private, no-store"}});
    if(error instanceof MembershipOfferError)return NextResponse.json(membershipOfferErrorBody(error),{status:error.status,headers:{"Cache-Control":"private, no-store"}});
    console.error("Card checkout failed", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ message: error instanceof CardOfferError?error.message:purchaseLimitMessage(error)||(error instanceof Error && /Your card price changed|grail|already in checkout|has sold|previous checkout|being prepared|membership needs|referral|card code|card offer|shipping address|CREDIT_CHANGED|CARD_UNAVAILABLE|previous checkout/.test(error.message)?error.message:"Checkout could not open. Please try again.") }, { status: 409 });
  }
}
