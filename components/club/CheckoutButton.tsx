"use client";
import {useMembershipExposure} from "../MembershipJourneyTracking";
import {priceSessionHeaders} from "../../lib/price-check-session";
import {cardDiscountPlan} from "../../lib/price-check-core";
import {PriceCheckExpiry} from "./BagProvider";
import {useEnrollmentOffers} from "./useEnrollmentOffers";
import {trackMeta} from "../../lib/meta/client";
import {recordUsage} from "../../lib/usage-client";
import BillingPlanSelector from '../BillingPlanSelector';
import {selectedMembershipPlan,membershipPlanQuery,type MembershipPlan} from '../../lib/membership-plan';
import {membershipQuote,type MembershipQuote} from "../../lib/checkout-presentation";
import {scannerOfferCode,enrollmentOfferQuery} from '../../lib/enrollment-campaign';
import {bagTotals} from "../../lib/bag";
import EnrollmentPriceSummary from "./EnrollmentPriceSummary";

import Link from "next/link";
import {useBag} from "./BagProvider";
import {cardQuery} from "../../lib/card-intent";
import AuthCompletionBridge from "./AuthCompletionBridge";
import ExistingAccountRedirect from "./ExistingAccountRedirect";
import { enrollmentSignInUrl, enrollmentIdentityUrl, enrollmentAuthResume, enrollmentAuthDestination } from "../../lib/enrollment-sign-in";
import { authAppearance } from "./auth-appearance";
import { SignUp, SignIn } from "@clerk/nextjs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, LockKeyhole, Plus } from "lucide-react";
const consentKey = "ssc_membership_consent";
import { enrollmentConsent,enrollmentConsentMatchesQuote,hasRecentEnrollmentConsent,type ConsentedCampaign } from "../../lib/enrollment-consent";
export default function CheckoutButton({ ready,mode, signedIn = false, autoContinue = false, identity, next,card,bagCheckout=false,initialOfferCode,initialPlan }: { initialPlan?:MembershipPlan;ready: boolean;mode:'test'|'live'; signedIn?: boolean; autoContinue?: boolean; identity?: "sign-in" | "sign-up"; next?: "trades";card?:string;cardPriceCents?:number;bagCheckout?:boolean;initialOfferCode?:string }) {
  const shoppingBag=useBag();
  const [billingPlan,setBillingPlan]=useState<MembershipPlan>(()=>selectedMembershipPlan(initialPlan));
  const [quoteNow,setQuoteNow]=useState(()=>Date.now());
  const membershipSummary=useRef<HTMLDivElement>(null);useMembershipExposure(membershipSummary,'membership_summary_view',!bagCheckout);
  const [intentRestored,setIntentRestored]=useState(false);
  const [resumeConsent,setResumeConsent]=useState(false);
  const [accepted,setAccepted]=useState(false),[pending,setPending]=useState(false),[details,setDetails]=useState(false);
  const [initialValues,setInitialValues]=useState<{firstName?:string;emailAddress?:string}>({});
  const [error,setError]=useState('');
  const started=useRef(false),checkoutRequest=useRef<AbortController|null>(null);
  const clearConsent=useCallback(()=>{checkoutRequest.current?.abort();setPending(false);setAccepted(false);setResumeConsent(false);started.current=false;try{sessionStorage.removeItem(consentKey);}catch{}},[]);
  const standardSubtotal=bagTotals(card==='bag'?shoppingBag.slugs:card?[card]:[],shoppingBag.standardPrices,shoppingBag.selection).memberCents;
  const offers=useEnrollmentOffers({mode,signedIn,initialOfferCode,plan:billingPlan,slugs:card==='bag'?shoppingBag.slugs:card?[card]:[],subtotalCents:standardSubtotal,onInvalidate:clearConsent});
  const promo=offers.cardOffer||undefined;
  const appliedCode=offers.membership;
  const selectedOffer=scannerOfferCode(appliedCode?.offerCode);
  const standard=bagTotals(card==='bag'?shoppingBag.slugs:card?[card]:[],shoppingBag.standardPrices,shoppingBag.selection),plan=cardDiscountPlan(standard.cards,shoppingBag.priceChecks,promo);
  const cardDiscount=promo?{...promo,discountCents:plan.promo?.discountCents||0}:undefined;
  const displayCardCents=plan.promo?standard.memberCents:plan.totalCents;
  const {setCardPromotion}=shoppingBag;
  useEffect(()=>{setCardPromotion(promo||null);return()=>setCardPromotion(null);},[promo,setCardPromotion]);
  const membershipCode=appliedCode?.code;
  const campaign=useMemo<ConsentedCampaign|undefined>(()=>appliedCode?.kind==='membership-campaign'&&appliedCode.offerCode&&appliedCode.termsVersion&&appliedCode.expiresAt?{offerCode:appliedCode.offerCode,termsVersion:appliedCode.termsVersion,membershipCents:appliedCode.membershipCents,expiresAt:appliedCode.expiresAt}:undefined,[appliedCode]);
  const offeredQuote=appliedCode||offers.fallbackQuote;
  const quote=offeredQuote?.plan===billingPlan?offeredQuote:membershipQuote(0,quoteNow,billingPlan);
  const firstYear=quote.membershipCents<quote.regularCents;
  const priceMoney=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100?2:0}).format(cents/100);
  const interval=billingPlan==='monthly'?'month':'year';
  const renewalCopy=`${firstYear?`Then ${priceMoney(quote.regularCents)}/${interval}. `:''}Renews ${billingPlan==='monthly'?'monthly':'annually'} until canceled.`;
  function changePlan(value:MembershipPlan){if(value===billingPlan)return;clearConsent();setError('');setQuoteNow(Date.now());setBillingPlan(value);try{const url=new URL(window.location.href);url.searchParams.set('plan',value);url.searchParams.delete('checkout');url.searchParams.delete('continue');window.history.replaceState(window.history.state,'',url);}catch{}}
  const planSelector=<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,marginBottom:16}}><BillingPlanSelector value={billingPlan} onChange={changePlan}/>{!bagCheckout&&<div className="membership-emblem" style={{width:44,height:44}} aria-hidden="true"><i/><b>✦</b></div>}</div>;
  const membershipPrice=<div ref={membershipSummary} className="join-membership-price"><div aria-live="polite" aria-atomic="true"><div className="price"><strong>{priceMoney(quote.membershipCents)}</strong><span>{firstYear?`first ${interval}`:`/ ${interval}`}</span></div><p className="join-renewal">{renewalCopy}</p></div><p className="join-separate">{card?'Cards are one-time purchases.':'Card purchases are separate.'}</p></div>;
  const enrollmentHeading=<>{planSelector}{membershipPrice}</>;
  const summary=appliedCode||card?<EnrollmentPriceSummary quote={quote} code={membershipCode} cardDiscount={cardDiscount} onRemovePromotion={offers.removeCard} onRemoveMembershipPromotion={offers.removeMembership} cardCents={card?displayCardCents:0}/>:null;
  const signIn=identity==='sign-in';
  const consentQuoteKey=JSON.stringify([billingPlan,quote.membershipCents,quote.regularCents,campaign?.termsVersion||quote.termsVersion]),lastConsentQuote=useRef(consentQuoteKey);
  useEffect(()=>{if(lastConsentQuote.current===consentQuoteKey)return;lastConsentQuote.current=consentQuoteKey;let matches=false;try{matches=enrollmentConsentMatchesQuote(JSON.parse(sessionStorage.getItem(consentKey)||'null'),campaign,Date.now(),quote.membershipCents,billingPlan);}catch{}if(!matches)clearConsent();},[consentQuoteKey,clearConsent,campaign,quote.membershipCents,billingPlan]);
  useEffect(()=>{const timer=setInterval(()=>setQuoteNow(Date.now()),30000);return()=>clearInterval(timer);},[]);
  useEffect(()=>{const restorePlan=()=>{clearConsent();setBillingPlan(selectedMembershipPlan(new URLSearchParams(window.location.search).get('plan')));setQuoteNow(Date.now());};window.addEventListener('popstate',restorePlan);return()=>window.removeEventListener('popstate',restorePlan);},[clearConsent]);
  useEffect(()=>()=>{checkoutRequest.current?.abort();started.current=false;},[]);
  const destinationSuffix = (next === "trades" ? "&next=trades" : "") + cardQuery(card)+enrollmentOfferQuery(selectedOffer)+membershipPlanQuery(billingPlan);
  const returnUrl = enrollmentAuthDestination(next,card,selectedOffer,billingPlan);
  useEffect(()=>{try{if(next === "trades")sessionStorage.setItem("ssc_membership_next",JSON.stringify({next:"trades",at:Date.now()}));}catch{}},[next]);
  async function checkout(consent:boolean) {
    if (!consent||offers.blocked||!offers.restored||selectedOffer&&!campaign||card&&(shoppingBag.priceCheckExpired||!shoppingBag.stockReady)) return;
    checkoutRequest.current?.abort();const request=new AbortController();checkoutRequest.current=request;
    setPending(true);setError("");
    try {
      const response=await fetch(card?"/api/cards/checkout":"/api/checkout",{method:"POST",headers:{"Content-Type":"application/json",...priceSessionHeaders()},signal:request.signal,body:JSON.stringify({acceptRenewal:true,plan:billingPlan,expectedMembershipCents:quote.membershipCents,membershipTermsVersion:campaign?.termsVersion||quote.termsVersion,...(card?{expectedCardCents:plan.totalCents}:{}),...(campaign?{offerCode:campaign.offerCode}:appliedCode?{referralCode:appliedCode.code}:{}),...(promo?{cardOfferCode:promo.code}:{}),...(card==="bag"?{slugs:shoppingBag.slugs}:card?{slug:card}:{})})});
      const result=await response.json() as {url?:string;message?:string;checkoutEventId?:string;code?:string;quote?:MembershipQuote};
      if(request.signal.aborted)return;
      if(result.code==='MEMBERSHIP_OFFER_CHANGED'){clearConsent();setDetails(false);offers.rejectMembership(result.message||'Review the current membership price and renewal terms.',result.quote);setError(result.message||'Review the current membership price and renewal terms.');setPending(false);return;}
      if(!response.ok || !result.url)throw new Error(result.message || "Checkout could not open. Please try again.");
      const url=new URL(result.url);
      const creditOrder=Boolean(card)&&url.origin===window.location.origin&&url.pathname==="/account/orders";
      if(!creditOrder&&(url.protocol!=="https:" || url.hostname!=="checkout.stripe.com"))throw new Error("Checkout could not open. Please try again.");
      try{sessionStorage.removeItem(consentKey);sessionStorage.removeItem("ssc_join_details");sessionStorage.removeItem("ssc_sign_in_enrollment");}catch{}
      if(!creditOrder)trackMeta('InitiateCheckout',{},result.checkoutEventId||crypto.randomUUID());
      window.location.assign(url.toString());
    }catch(error){if(request.signal.aborted)return;setError(error instanceof Error ? error.message : "Checkout could not open.");setPending(false);if(card)await shoppingBag.refresh();}
  }
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{
    try {
      const prefill=JSON.parse(sessionStorage.getItem("ssc_join_details") || "{}");
      setInitialValues({firstName:typeof prefill.firstName==="string" ? prefill.firstName:undefined,emailAddress:typeof prefill.emailAddress==="string" ? prefill.emailAddress:undefined});
      const consent=JSON.parse(sessionStorage.getItem(consentKey)||"null");
      setResumeConsent(hasRecentEnrollmentConsent(consent,Date.now(),billingPlan));
      const resume=enrollmentAuthResume(identity,window.location.hash,consent);
      if(resume.showIdentity){setAccepted(resume.accepted&&hasRecentEnrollmentConsent(consent,Date.now(),billingPlan));setDetails(true);}
    }catch{/* Consent is never assumed from invalid or unavailable storage. */}
    try{if(signedIn&&sessionStorage.getItem('ssc_membership_auth_pending')==='1'){void recordUsage('auth_complete',undefined,'membership');sessionStorage.removeItem('ssc_membership_auth_pending');}}catch{}
    setIntentRestored(true);
    });return()=>cancelAnimationFrame(frame);
  // Restore the external enrollment intent; field edits must not restart checkout.
  },[signedIn,ready,autoContinue,card,shoppingBag.slugs.length,identity,mode,initialOfferCode,billingPlan]);
  useEffect(()=>{
    if(!intentRestored||!offers.restored||offers.blocked||!signedIn||!ready||!autoContinue||(card==='bag'&&(!shoppingBag.slugs.length||shoppingBag.priceCheckExpired||!shoppingBag.stockReady))||started.current)return;
    const frame=requestAnimationFrame(()=>{try{const consent=JSON.parse(sessionStorage.getItem(consentKey)||'null');if(!enrollmentConsentMatchesQuote(consent,campaign,Date.now(),quote.membershipCents,billingPlan)||started.current){clearConsent();return;}started.current=true;const url=new URL(window.location.href);url.searchParams.delete('checkout');window.history.replaceState(window.history.state,'',url);setAccepted(true);void checkout(true);}catch{/* Invalid consent cannot resume checkout. */}});
    return()=>cancelAnimationFrame(frame);
  // Resume only after the restored code is verified or discarded; never read a storage fallback at submission.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[intentRestored,signedIn,ready,autoContinue,card,shoppingBag.slugs.length,offers.restored,offers.blocked,appliedCode?.code,promo?.code,promo?.discountCents,campaign?.termsVersion,campaign?.membershipCents,billingPlan,quote.termsVersion,quote.membershipCents,quote.regularCents,shoppingBag.priceCheckExpired,shoppingBag.stockReady]);
  function proceed(){
    if(!accepted||pending||offers.blocked||!offers.restored)return;
    recordUsage("signup_start",undefined,"membership");
    if(!signedIn){recordUsage("auth_required",undefined,"membership");try{sessionStorage.setItem("ssc_membership_auth_pending","1");}catch{}}
    if(signedIn){void checkout(true);return;}
    try{sessionStorage.setItem(consentKey,JSON.stringify(enrollmentConsent(campaign,Date.now(),quote.membershipCents,billingPlan)));}catch{}
    window.history.replaceState(window.history.state,"",enrollmentIdentityUrl(window.location.href,signIn?"sign-in":"sign-up"));
    setDetails(true);
  }
  function changeConsent(value:boolean){
    setAccepted(value);
    if(bagCheckout||details)try{if(value)sessionStorage.setItem(consentKey,JSON.stringify(enrollmentConsent(campaign,Date.now(),quote.membershipCents,billingPlan)));else sessionStorage.removeItem(consentKey);}catch{}
  }
  function beginBagIdentity(){
    if(!accepted&&!signIn)return;
    if(accepted){void recordUsage("signup_start",undefined,"membership");void recordUsage("auth_required",undefined,"membership");try{sessionStorage.setItem("ssc_membership_auth_pending","1");}catch{}}
  }
  const codeEntry=<>
    {(!appliedCode||Boolean(card&&!promo)||offers.input)&&<details className="referral-entry" open={Boolean(offers.input)}><summary><span>Add a code</span><Plus size={14} strokeWidth={1.5} aria-hidden="true"/></summary><label><input aria-label="Code" value={offers.input} maxLength={32} autoCapitalize="characters" spellCheck={false} onChange={event=>offers.change(event.target.value)} placeholder="Enter your code" aria-describedby="enrollment-code-status"/></label>{offers.input&&<button type="button" className="enrollment-code-retry" onClick={offers.discardInput}>Remove code</button>}</details>}
    {offers.status&&<p id="enrollment-code-status" className="enrollment-code-status" role="status">{offers.status}</p>}
    {offers.blocked&&!offers.status.startsWith('Checking')&&offers.hasMembershipIntent&&!appliedCode&&<button type="button" className="enrollment-code-retry" onClick={offers.removeMembership}>Continue without membership code</button>}
    {offers.blocked&&!offers.status.startsWith('Checking')&&offers.hasCardIntent&&!promo&&<button type="button" className="enrollment-code-retry" onClick={offers.removeCard}>Remove card code</button>}
    {offers.status.includes('Try again')&&<button className="enrollment-code-retry" type="button" onClick={offers.retry}>Try again</button>}
  </>;
  const consentField=<label className="club-consent"><input type="checkbox" checked={accepted} onChange={e=>changeConsent(e.target.checked)}/><span>I agree to the <Link href="/membership/terms">membership terms</Link>.</span></label>;
  const bagIdentityAppearance={...authAppearance,options:{...authAppearance.options,socialButtonsPlacement:"top" as const},elements:{...authAppearance.elements,footerAction:{display:"none"},...(!accepted&&!signIn?{form:{...authAppearance.elements.form,display:"none"},dividerRow:{display:"none"}}:{})}};
  if(bagCheckout)return <div className="bag-enrollment">
    {!signedIn&&<AuthCompletionBridge destination={returnUrl}/>}
    <PriceCheckExpiry/>{(signedIn||!signIn)&&planSelector}{!signedIn&&signIn?<dl className="enrollment-price-summary"><div><dt>Cards</dt><dd>{priceMoney(bagTotals(shoppingBag.slugs,shoppingBag.prices,shoppingBag.selection).memberCents)}</dd></div></dl>:<><EnrollmentPriceSummary compact quote={quote} code={membershipCode} cardDiscount={cardDiscount} onRemovePromotion={offers.removeCard} onRemoveMembershipPromotion={offers.removeMembership} cardCents={displayCardCents}/><p className="bag-membership-renewal">{renewalCopy}</p></>}
    {!ready?<p className="club-form-error">Checkout is unavailable. Please try again.</p>:<div className="checkout-controls">
      {(!signIn||signedIn)&&<>{codeEntry}{consentField}</>}
      {signedIn?<button className="button club-wide" type="button" onClick={proceed} disabled={!accepted||pending||(offers.blocked||!offers.restored)||shoppingBag.priceCheckExpired||!shoppingBag.stockReady}>{pending?"Opening secure checkout…":"Continue to payment"}<ArrowRight size={16}/></button>:<div className="bag-checkout-auth" onClickCapture={event=>{if((event.target as HTMLElement).closest('button'))beginBagIdentity();}} onSubmitCapture={beginBagIdentity}>
        <div className="bag-account-heading"><span>{signIn?"Sign in to continue":"Create your account"}</span><Link href={(signIn?"/checkout?bag=1&identity=sign-up":"/checkout?bag=1&identity=sign-in")+enrollmentOfferQuery(selectedOffer)+membershipPlanQuery(billingPlan)}>{signIn?"Create an account":"Sign in instead"}</Link></div>
        <fieldset disabled={(!accepted&&!signIn)||(!signIn&&(offers.blocked||!offers.restored))}><legend className="sr-only">Your account</legend>
        {signIn?<SignIn oauthFlow="redirect" appearance={bagIdentityAppearance} routing="hash" forceRedirectUrl={returnUrl} signUpForceRedirectUrl={returnUrl} signUpUrl={"/checkout?bag=1&identity=sign-up"+enrollmentOfferQuery(selectedOffer)+membershipPlanQuery(billingPlan)}/>:<><ExistingAccountRedirect bagCheckout card="bag" offerCode={selectedOffer} plan={billingPlan}/><SignUp oauthFlow="redirect" appearance={bagIdentityAppearance} routing="hash" initialValues={initialValues} forceRedirectUrl={returnUrl} signInForceRedirectUrl={returnUrl} signInUrl={"/checkout?bag=1&identity=sign-in"+enrollmentOfferQuery(selectedOffer)+membershipPlanQuery(billingPlan)}/></>}
        </fieldset>
      </div>}
      <p className="club-small join-payment-note"><LockKeyhole size={12}/>Secure payment through Stripe.</p>{error&&<p className="club-form-error" role="alert">{error}</p>}
    </div>}
  </div>;
  if(!ready)return <>{enrollmentHeading}<div className="checkout-unavailable"><p>Checkout is unavailable. Please try again.</p></div></>;
  // Clerk owns the identity redirect. Do not race it with a second document
  // navigation or flash editable enrollment controls during the Stripe handoff.
  if(!error&&(pending||(autoContinue&&(!intentRestored||!offers.restored||(signedIn&&resumeConsent)))))return <>{enrollmentHeading}{summary}<div className="checkout-controls" role="status" aria-live="polite"><button className="button club-wide" type="button" disabled>Opening secure checkout…<ArrowRight size={16}/></button><p className="club-small join-payment-note"><LockKeyhole size={12}/> Secure payment through Stripe.</p></div></>;
  if(details && !signedIn)return <>{enrollmentHeading}{summary}<div className="join-inline-identity"><p className="eyebrow">Your details</p>{!accepted&&consentField}<fieldset disabled={!accepted} style={{border:0,padding:0,margin:0,minWidth:0}}>{signIn ? <SignIn oauthFlow="redirect" appearance={authAppearance} routing="hash" forceRedirectUrl={returnUrl} signUpForceRedirectUrl={returnUrl} signUpUrl={`/join?identity=sign-up${destinationSuffix}`}/>:<><ExistingAccountRedirect next={next} card={card} offerCode={selectedOffer} plan={billingPlan}/><SignUp oauthFlow="redirect" appearance={authAppearance} routing="hash" initialValues={initialValues} forceRedirectUrl={returnUrl} signInForceRedirectUrl={returnUrl} signInUrl={enrollmentSignInUrl(next,card,selectedOffer,billingPlan)}/></>}</fieldset></div></>;
  return <>{enrollmentHeading}{summary}<div className="checkout-controls">{codeEntry}{consentField}<button className="button club-wide" type="button" onClick={proceed} disabled={!accepted || pending || (offers.blocked||!offers.restored)}>{pending ? "Opening secure checkout…" : "Become a member"}<ArrowRight size={16}/></button><p className="club-small join-payment-note"><LockKeyhole size={12}/> Secure payment through Stripe.</p>{error && <p className="club-form-error" role="alert">{error}</p>}</div></>;
}
