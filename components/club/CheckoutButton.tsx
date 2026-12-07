"use client";
import {useMembershipExposure} from "../MembershipJourneyTracking";
import {priceSessionHeaders} from "../../lib/price-check-session";
import {cardDiscountPlan} from "../../lib/price-check-core";
import {PriceCheckExpiry} from "./BagProvider";
import type {CardOfferQuote} from "../../lib/card-offer-core";
import {trackMeta} from "../../lib/meta/client";
import {recordUsage} from "../../lib/usage-client";
import {membershipQuote,type MembershipQuote} from "../../lib/checkout-presentation";
import {restoreEnrollmentReferral,saveEnrollmentReferral} from '../../lib/enrollment-referral';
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
import { useEffect, useRef, useState } from "react";
import { ArrowRight, LockKeyhole, Plus } from "lucide-react";
const consentKey = "ssc_membership_consent";
import { enrollmentTermsVersion, hasRecentEnrollmentConsent } from "../../lib/enrollment-consent";
export default function CheckoutButton({ ready,mode, signedIn = false, autoContinue = false, identity, next,card,cardPriceCents,bagCheckout=false }: { ready: boolean;mode:'test'|'live'; signedIn?: boolean; autoContinue?: boolean; identity?: "sign-in" | "sign-up"; next?: "trades";card?:string;cardPriceCents?:number;bagCheckout?:boolean }) {
  const shoppingBag=useBag();
  const membershipSummary=useRef<HTMLDivElement>(null);useMembershipExposure(membershipSummary,'membership_summary_view',!bagCheckout);
  const [referral,setReferral]=useState("");
  const restoredReferral=useRef<string|null>(null);
  const [intentRestored,setIntentRestored]=useState(false);
  const [resumeConsent,setResumeConsent]=useState(false);
  function removeSavedReferral(){try{saveEnrollmentReferral(sessionStorage,mode,'');}catch{}const url=new URL(window.location.href);url.searchParams.delete('ref');window.history.replaceState(window.history.state,'',url);}
  const [codePreview,setCodePreview]=useState<(MembershipQuote&{code:string;kind?:"cards";discountCents?:number;subtotalCents?:number})|null>(null),[codeStatus,setCodeStatus]=useState(''),[codeRetry,retryCode]=useState(0);
  const codeValue=referral.trim().toUpperCase(),appliedCode=codePreview?.code===codeValue&&!!codeValue&&(codePreview.kind!=="cards"||codePreview.subtotalCents===(card==="bag"?bagTotals(shoppingBag.slugs,shoppingBag.standardPrices,shoppingBag.selection).memberCents:cardPriceCents))?codePreview:null;
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>{setCodePreview(null);setCodeStatus(codeValue?'Checking code…':'');if(!codeValue)return;void fetch('/api/membership/offer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:codeValue,...(card==="bag"?{slugs:shoppingBag.slugs}:card?{slugs:[card]}:{})}),signal:controller.signal}).then(async response=>{
      const result=await response.json() as MembershipQuote&{code:string;kind?:"cards";discountCents?:number;subtotalCents?:number;message?:string};if(controller.signal.aborted)return;
      if(!response.ok){if(response.status===400&&result.message==='This code is not available.'&&restoredReferral.current===codeValue){restoredReferral.current=null;removeSavedReferral();setReferral('');setCodeStatus('');return;}setCodeStatus(result.message||'This code is not available.');return;}
      setCodePreview(result);setCodeStatus(result.kind==='cards'?'Applied to cards only. Membership fees are excluded.':result.codeDiscountCents?'Applied to your first-year membership.':'Referral applied. Your membership price is unchanged.');
    }).catch(()=>{if(!controller.signal.aborted)setCodeStatus('We couldn’t check your code. Try again.');});},350);
    return()=>{clearTimeout(timer);controller.abort();};
  // Validate against published prices. Display prices change when this promotion wins
  // over a price check; using them here repeatedly clears and reapplies the code.
  // Storage cleanup uses the same billing environment as this enrollment page.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[codeValue,codeRetry,mode,card,shoppingBag.slugs.join(","),JSON.stringify(shoppingBag.standardPrices),cardPriceCents]);
  function removePromotion(){removeSavedReferral();setReferral("");setCodePreview(null);setCodeStatus("");}
  const promo=appliedCode?.kind==="cards"?appliedCode as unknown as CardOfferQuote:undefined;
  const standard=bagTotals(card==='bag'?shoppingBag.slugs:card?[card]:[],shoppingBag.standardPrices,shoppingBag.selection),plan=cardDiscountPlan(standard.cards,shoppingBag.priceChecks,promo);
  const cardDiscount=promo?{...promo,discountCents:plan.promo?.discountCents||0}:undefined;
  const displayCardCents=plan.promo?standard.memberCents:plan.totalCents;
  const {setCardPromotion}=shoppingBag;
  useEffect(()=>{setCardPromotion(promo||null);return()=>setCardPromotion(null);},[promo,setCardPromotion]);
  const membershipCode=appliedCode?.kind!=="cards"?appliedCode?.code:undefined;
  const quote=appliedCode||membershipQuote();
  const firstYear=quote.membershipCents<quote.regularCents;
  const priceMoney=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100?2:0}).format(cents/100);
  const membershipPrice=<div ref={membershipSummary} className="join-membership-price"><div className="price"><strong>{priceMoney(quote.membershipCents)}</strong><span>{firstYear?'first year':'/ year'}</span></div><p className="join-renewal">{firstYear?`Then ${priceMoney(quote.regularCents)}/year. `:''}Renews annually until canceled.</p><p className="join-separate">{card?'Cards are one-time purchases.':'Card purchases are separate.'}</p></div>;
  const summary=appliedCode||card?<EnrollmentPriceSummary quote={appliedCode||membershipQuote()} code={membershipCode} cardDiscount={cardDiscount} onRemovePromotion={removePromotion} cardCents={card?displayCardCents:0}/>:null;
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState(false);
  const [details, setDetails] = useState(false);
  const signIn = identity === "sign-in";
  const [initialValues, setInitialValues] = useState<{firstName?:string;emailAddress?:string}>({});
  const [error, setError] = useState("");
  const started = useRef(false);
  const checkoutRequest=useRef<AbortController|null>(null);
  useEffect(()=>()=>{checkoutRequest.current?.abort();started.current=false;},[]);
  const destinationSuffix = (next === "trades" ? "&next=trades" : "") + cardQuery(card);
  const returnUrl = enrollmentAuthDestination(next,card);
  useEffect(()=>{try{if(next === "trades")sessionStorage.setItem("ssc_membership_next",JSON.stringify({next:"trades",at:Date.now()}));}catch{}},[next]);
  async function checkout(consent: boolean,verifiedReferral?:string) {
    if (!consent||card&&(shoppingBag.priceCheckExpired||!shoppingBag.stockReady)) return;
    checkoutRequest.current?.abort();const request=new AbortController();checkoutRequest.current=request;
    setPending(true);setError("");
    try {
      const response=await fetch(card?"/api/cards/checkout":"/api/checkout",{method:"POST",headers:{"Content-Type":"application/json",...priceSessionHeaders()},signal:request.signal,body:JSON.stringify({acceptRenewal:true,...(card?{expectedCardCents:plan.totalCents}:{}),...(appliedCode?.kind==="cards"?{cardOfferCode:verifiedReferral}:{referralCode:verifiedReferral}),...(card==="bag"?{slugs:shoppingBag.slugs}:card?{slug:card}:{})})});
      const result=await response.json() as {url?:string;message?:string;checkoutEventId?:string};
      if(request.signal.aborted)return;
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
      const referralCode=restoreEnrollmentReferral(sessionStorage,mode,new URLSearchParams(window.location.search).get('ref'));restoredReferral.current=referralCode||null;setReferral(referralCode);
      const prefill=JSON.parse(sessionStorage.getItem("ssc_join_details") || "{}");
      setInitialValues({firstName:typeof prefill.firstName==="string" ? prefill.firstName:undefined,emailAddress:typeof prefill.emailAddress==="string" ? prefill.emailAddress:undefined});
      const consent=JSON.parse(sessionStorage.getItem(consentKey)||"null");
      setResumeConsent(hasRecentEnrollmentConsent(consent));
      const resume=enrollmentAuthResume(identity,window.location.hash,consent);
      if(resume.showIdentity){setAccepted(resume.accepted);setDetails(true);}
    }catch{/* Consent is never assumed from invalid or unavailable storage. */}
    try{if(signedIn&&sessionStorage.getItem('ssc_membership_auth_pending')==='1'){void recordUsage('auth_complete',undefined,'membership');sessionStorage.removeItem('ssc_membership_auth_pending');}}catch{}
    setIntentRestored(true);
    });return()=>cancelAnimationFrame(frame);
  // Restore the external enrollment intent; field edits must not restart checkout.
  },[signedIn,ready,autoContinue,card,shoppingBag.slugs.length,identity,mode]);
  useEffect(()=>{
    if(!intentRestored||!signedIn||!ready||!autoContinue||(card==='bag'&&(!shoppingBag.slugs.length||shoppingBag.priceCheckExpired||!shoppingBag.stockReady))||(codeValue&&!appliedCode)||started.current)return;
    const frame=requestAnimationFrame(()=>{try{const consent=JSON.parse(sessionStorage.getItem(consentKey)||'null');if(!hasRecentEnrollmentConsent(consent)||started.current)return;started.current=true;const url=new URL(window.location.href);url.searchParams.delete('checkout');window.history.replaceState(window.history.state,'',url);setAccepted(true);void checkout(true,appliedCode?.code);}catch{/* Invalid consent cannot resume checkout. */}});
    return()=>cancelAnimationFrame(frame);
  // Resume only after the restored code is verified or discarded; never read a storage fallback at submission.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[intentRestored,signedIn,ready,autoContinue,card,shoppingBag.slugs.length,codeValue,appliedCode?.code,shoppingBag.priceCheckExpired,shoppingBag.stockReady]);
  function proceed(){
    if(!accepted || pending || Boolean(codeValue&&!appliedCode))return;
    recordUsage("signup_start",undefined,"membership");
    if(!signedIn){recordUsage("auth_required",undefined,"membership");try{sessionStorage.setItem("ssc_membership_auth_pending","1");}catch{}}
    if(signedIn){void checkout(true,appliedCode?.code);return;}
    try{sessionStorage.setItem(consentKey,JSON.stringify({version:enrollmentTermsVersion,at:Date.now()}));}catch{}
    window.history.replaceState(window.history.state,"",enrollmentIdentityUrl(window.location.href,signIn?"sign-in":"sign-up"));
    setDetails(true);
  }
  function changeConsent(value:boolean){
    setAccepted(value);
    if(bagCheckout)try{if(value)sessionStorage.setItem(consentKey,JSON.stringify({version:enrollmentTermsVersion,at:Date.now()}));else sessionStorage.removeItem(consentKey);}catch{}
  }
  function beginBagIdentity(){
    if(!accepted&&!signIn)return;
    if(accepted){void recordUsage("signup_start",undefined,"membership");void recordUsage("auth_required",undefined,"membership");try{sessionStorage.setItem("ssc_membership_auth_pending","1");}catch{}}
  }
  const codeEntry=cardDiscount?null:<details className="referral-entry" open={Boolean(codeValue)}><summary><span>Add a code</span><Plus size={14} strokeWidth={1.5} aria-hidden="true"/></summary><label><input aria-label="Code" value={referral} maxLength={32} autoCapitalize="characters" spellCheck={false} onChange={e=>{const code=e.target.value.toUpperCase();restoredReferral.current=null;setReferral(code);try{saveEnrollmentReferral(sessionStorage,mode,code);}catch{}const url=new URL(window.location.href);url.searchParams.delete('ref');window.history.replaceState(window.history.state,'',url);}} placeholder="Enter your code" aria-describedby="enrollment-code-status"/></label><p id="enrollment-code-status" className="enrollment-code-status" role="status">{codeStatus}</p>{codeValue&&<button type="button" className="enrollment-code-retry" onClick={()=>{removeSavedReferral();setReferral("");}}>Remove code</button>}{codeStatus.includes("Try again")&&<button className="enrollment-code-retry" type="button" onClick={()=>retryCode(n=>n+1)}>Try again</button>}</details>;
  const consentField=<label className="club-consent"><input type="checkbox" checked={accepted} onChange={e=>changeConsent(e.target.checked)}/><span>I agree to the <Link href="/membership/terms">membership terms</Link>.</span></label>;
  const bagIdentityAppearance={...authAppearance,options:{...authAppearance.options,socialButtonsPlacement:"top" as const},elements:{...authAppearance.elements,footerAction:{display:"none"},...(!accepted&&!signIn?{form:{...authAppearance.elements.form,display:"none"},dividerRow:{display:"none"}}:{})}};
  if(bagCheckout)return <div className="bag-enrollment">
    {!signedIn&&<AuthCompletionBridge destination={returnUrl}/>}
    <PriceCheckExpiry/>{!signedIn&&signIn?<dl className="enrollment-price-summary"><div><dt>Cards</dt><dd>{priceMoney(bagTotals(shoppingBag.slugs,shoppingBag.prices,shoppingBag.selection).memberCents)}</dd></div></dl>:<><EnrollmentPriceSummary compact quote={quote} code={membershipCode} cardDiscount={cardDiscount} onRemovePromotion={removePromotion} cardCents={displayCardCents}/><p className="bag-membership-renewal">{firstYear?`Then ${priceMoney(quote.regularCents)}/year. `:''}Renews annually until canceled.</p></>}
    {!ready?<p className="club-form-error">Checkout is unavailable. Please try again.</p>:<div className="checkout-controls">
      {(!signIn||signedIn)&&<>{codeEntry}{consentField}</>}
      {signedIn?<button className="button club-wide" type="button" onClick={proceed} disabled={!accepted||pending||Boolean(codeValue&&!appliedCode)||shoppingBag.priceCheckExpired||!shoppingBag.stockReady}>{pending?"Opening secure checkout…":"Continue to payment"}<ArrowRight size={16}/></button>:<div className="bag-checkout-auth" onClickCapture={event=>{if((event.target as HTMLElement).closest('button'))beginBagIdentity();}} onSubmitCapture={beginBagIdentity}>
        <div className="bag-account-heading"><span>{signIn?"Sign in to continue":"Create your account"}</span><Link href={signIn?"/checkout?bag=1&identity=sign-up":"/checkout?bag=1&identity=sign-in"}>{signIn?"Create an account":"Sign in instead"}</Link></div>
        <fieldset disabled={(!accepted&&!signIn)||(!signIn&&Boolean(codeValue&&!appliedCode))}><legend className="sr-only">Your account</legend>
        {signIn?<SignIn oauthFlow="redirect" appearance={bagIdentityAppearance} routing="hash" forceRedirectUrl={returnUrl} signUpForceRedirectUrl={returnUrl} signUpUrl="/checkout?bag=1&identity=sign-up"/>:<><ExistingAccountRedirect bagCheckout card="bag"/><SignUp oauthFlow="redirect" appearance={bagIdentityAppearance} routing="hash" initialValues={initialValues} forceRedirectUrl={returnUrl} signInForceRedirectUrl={returnUrl} signInUrl="/checkout?bag=1&identity=sign-in"/></>}
        </fieldset>
      </div>}
      <p className="club-small join-payment-note"><LockKeyhole size={12}/>Secure payment through Stripe.</p>{error&&<p className="club-form-error" role="alert">{error}</p>}
    </div>}
  </div>;
  if(!ready)return <>{membershipPrice}<div className="checkout-unavailable"><p>Checkout is unavailable. Please try again.</p></div></>;
  // Clerk owns the identity redirect. Do not race it with a second document
  // navigation or flash editable enrollment controls during the Stripe handoff.
  if(!error&&(pending||(autoContinue&&(!intentRestored||(signedIn&&resumeConsent)))))return <>{membershipPrice}{summary}<div className="checkout-controls" role="status" aria-live="polite"><button className="button club-wide" type="button" disabled>Opening secure checkout…<ArrowRight size={16}/></button><p className="club-small join-payment-note"><LockKeyhole size={12}/> Secure payment through Stripe.</p></div></>;
  if(details && !signedIn)return <>{membershipPrice}{summary}<div className="join-inline-identity"><p className="eyebrow">Your details</p>{signIn ? <SignIn oauthFlow="redirect" appearance={authAppearance} routing="hash" forceRedirectUrl={returnUrl} signUpForceRedirectUrl={returnUrl} signUpUrl={`/join?identity=sign-up${destinationSuffix}`}/>:<><ExistingAccountRedirect next={next} card={card}/><SignUp oauthFlow="redirect" appearance={authAppearance} routing="hash" initialValues={initialValues} forceRedirectUrl={returnUrl} signInForceRedirectUrl={returnUrl} signInUrl={enrollmentSignInUrl(next,card)}/></>}</div></>;
  return <>{membershipPrice}{summary}<div className="checkout-controls">{codeEntry}{consentField}<button className="button club-wide" type="button" onClick={proceed} disabled={!accepted || pending || Boolean(codeValue&&!appliedCode)}>{pending ? "Opening secure checkout…" : "Become a member"}<ArrowRight size={16}/></button><p className="club-small join-payment-note"><LockKeyhole size={12}/> Secure payment through Stripe.</p>{error && <p className="club-form-error" role="alert">{error}</p>}</div></>;
}
