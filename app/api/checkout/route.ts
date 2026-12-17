import {parseMembershipPlan} from '../../../lib/membership-plan';
import {publicFormBody,FormRequestError} from '../../../lib/public-form-request';
import {MembershipOfferError,membershipOfferErrorBody,normalizeMembershipCampaign} from '../../../lib/membership-campaign-core';
import {after} from 'next/server';
import {observeCheckout,dispatchConversions} from "../../../lib/meta/server";
import {validatedReferral} from "../../../lib/referrals";
import { getMember } from "../../../lib/member-session";
import { membershipForUser } from "../../../lib/member-subscription";
import { billingCustomer } from "../../../lib/member-billing";
import { NextResponse } from "next/server";
import { billingConfig, checkoutOrigin } from "../../../lib/billing-config";
import {managedCheckout} from "../../../lib/inventory";
import { getStripe } from "../../../lib/stripe";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const baseConfig = billingConfig();
  if (!baseConfig.paymentReady) return NextResponse.json({ message: "Membership checkout is unavailable. Please try again." }, { status: 503 });
  try {
    const origin = checkoutOrigin(request.headers.get("origin"));
    // Prevent another website from creating checkout sessions on a visitor's behalf.
    if (!origin) return NextResponse.json({ message: "Please start checkout from Slab Supply Co." }, { status: 403 });
    if (Number(request.headers.get("content-length") || 0) > 2000) return NextResponse.json({ message: "Request too large." }, { status: 413 });
    const body = await publicFormBody(request,2000);
    const plan=parseMembershipPlan(body?.plan);
    if(!plan)return NextResponse.json({message:'Choose Annual or Monthly membership before continuing.'},{status:400});
    if(body?.acceptRenewal!==true)return NextResponse.json({message:'Please confirm the membership renewal terms.'},{status:400});
    if(!Number.isSafeInteger(body.expectedMembershipCents)||typeof body.membershipTermsVersion!=='string')return NextResponse.json({message:'Review the selected membership price and renewal terms before continuing.'},{status:400});
    const config=billingConfig(process.env,plan);
    if(!config.ready)return NextResponse.json({message:'Membership checkout is unavailable. Please try again.'},{status:503});
    const member = await getMember();
    if (!member) return NextResponse.json({ message: "Sign in before starting checkout." }, { status: 401 });
    if (!member.email) return NextResponse.json({ message: "Verify your account email before starting checkout." }, { status: 403 });
    const membership = await membershipForUser(member.id);
    if (membership.state === "active-test") return NextResponse.json({ message: "This account already has a membership. Manage it from My account." }, { status: 409 });
    if (membership.state === "unavailable") return NextResponse.json({ message: "Membership status could not be checked. Try again shortly." }, { status: 503 });
    const offerCode=normalizeMembershipCampaign(body?.offerCode)||undefined;
    if(body?.offerCode!==undefined&&body?.offerCode!==null&&typeof body.offerCode!=='string')throw new MembershipOfferError('This membership offer is not available.');
    const referralCode=await validatedReferral(body?.referralCode,member.id);
    const stripe = getStripe();
    const customerId = await billingCustomer(stripe, { id: member.id, email: member.email });
    let checkoutEventId:string|undefined;
    const url=await managedCheckout({slugs:[],membership:true,plan,priceId:config.priceId,origin,userId:member.id,customerId,referralCode,offerCode,expectedMembershipCents:body?.expectedMembershipCents,membershipTermsVersion:body?.membershipTermsVersion},async session=>{checkoutEventId=await observeCheckout(request,session);});
    after(dispatchConversions);
    return NextResponse.json({ url,checkoutEventId }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if(error instanceof FormRequestError)return NextResponse.json({message:"Start checkout from Slab Supply Co. and try again."},{status:error.status,headers:{"Cache-Control":"private, no-store"}});
    if(error instanceof MembershipOfferError)return NextResponse.json(membershipOfferErrorBody(error),{status:error.status,headers:{"Cache-Control":"private, no-store"}});
    console.error("Test checkout creation failed", error instanceof Error ? error.message : "Unknown error");
    if(error instanceof Error&&/referral code|referral has/.test(error.message))return NextResponse.json({message:error.message},{status:400});
    return NextResponse.json({ message: "Checkout is unavailable just now. Please try again. Your membership is available from My account." }, { status: 503 });
  }
}
