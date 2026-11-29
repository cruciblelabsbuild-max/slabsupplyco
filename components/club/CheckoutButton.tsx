"use client";
import { annualMembership } from "../../lib/membership-plan";

import Link from "next/link";
import {useBag} from "./BagProvider";
import {cardQuery} from "../../lib/card-intent";
import AuthCompletionBridge from "./AuthCompletionBridge";
import ExistingAccountRedirect from "./ExistingAccountRedirect";
import { enrollmentSignInUrl } from "../../lib/enrollment-sign-in";
import { enrollmentArrivalUrl } from "../../lib/member-arrival";
import { authAppearance } from "./auth-appearance";
import { SignUp, SignIn } from "@clerk/nextjs";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, LockKeyhole } from "lucide-react";
const consentKey = "ssc_membership_consent";
import { enrollmentTermsVersion, hasRecentEnrollmentConsent } from "../../lib/enrollment-consent";
export default function CheckoutButton({ ready, signedIn = false, autoContinue = false, identity, next,card }: { ready: boolean; signedIn?: boolean; autoContinue?: boolean; identity?: "sign-in" | "sign-up"; next?: "trades";card?:string }) {
  const shoppingBag=useBag();
  const [referral,setReferral]=useState("");
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState(false);
  const [details, setDetails] = useState(false);
  const signIn = identity === "sign-in";
  const [initialValues, setInitialValues] = useState<{firstName?:string;emailAddress?:string}>({});
  const [error, setError] = useState("");
  const started = useRef(false);
  const destinationSuffix = (next === "trades" ? "&next=trades" : "") + cardQuery(card);
  const returnUrl = enrollmentArrivalUrl(next,card);
  useEffect(()=>{try{if(next === "trades")sessionStorage.setItem("ssc_membership_next",JSON.stringify({next:"trades",at:Date.now()}));}catch{}},[next]);
  function storedReferral(){try{return sessionStorage.getItem("ssc_referral_code");}catch{return null;}}
  async function checkout(consent: boolean) {
    if (!consent) return;
    setPending(true);setError("");
    try {
      const response=await fetch(card?"/api/cards/checkout":"/api/checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({acceptRenewal:true,referralCode:referral||storedReferral()||undefined,...(card==="bag"?{slugs:shoppingBag.slugs}:card?{slug:card}:{})})});
      const result=await response.json() as {url?:string;message?:string};
      if(!response.ok || !result.url)throw new Error(result.message || "Checkout could not open. Please try again.");
      const url=new URL(result.url);
      if(url.protocol!=="https:" || url.hostname!=="checkout.stripe.com")throw new Error("Checkout could not open. Please try again.");
      try{sessionStorage.removeItem(consentKey);sessionStorage.removeItem("ssc_join_details");}catch{}
      window.location.assign(url.toString());
    }catch(error){setError(error instanceof Error ? error.message : "Checkout could not open.");setPending(false);}
  }
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{
    try {
      const referralCode=new URLSearchParams(window.location.search).get("ref")||sessionStorage.getItem("ssc_referral_code")||"";setReferral(referralCode);if(referralCode)sessionStorage.setItem("ssc_referral_code",referralCode);
      const prefill=JSON.parse(sessionStorage.getItem("ssc_join_details") || "{}");
      setInitialValues({firstName:typeof prefill.firstName==="string" ? prefill.firstName:undefined,emailAddress:typeof prefill.emailAddress==="string" ? prefill.emailAddress:undefined});
      const consent=JSON.parse(sessionStorage.getItem(consentKey)||"null");
      if(identity&&hasRecentEnrollmentConsent(consent)){setAccepted(true);setDetails(true);}
      if((card!=="bag" || shoppingBag.slugs.length>0) && signedIn && ready && autoContinue && hasRecentEnrollmentConsent(consent) && !started.current){started.current=true;setAccepted(true);void checkout(true);}
    }catch{/* Consent is never assumed from invalid or unavailable storage. */}
    });return()=>cancelAnimationFrame(frame);
  // Restore the external enrollment intent once; field edits must not restart checkout.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[signedIn,ready,autoContinue,card,shoppingBag.slugs.length,identity]);
  function proceed(){
    if(!accepted || pending)return;
    if(signedIn){void checkout(true);return;}
    try{sessionStorage.setItem(consentKey,JSON.stringify({version:enrollmentTermsVersion,at:Date.now()}));}catch{}
    setDetails(true);
  }
  if(!ready)return <div className="checkout-unavailable"><p>Checkout is unavailable. Please try again.</p></div>;
  if(details && !signedIn)return <div className="join-inline-identity"><AuthCompletionBridge destination={returnUrl}/><p className="eyebrow">Your details</p>{signIn ? <SignIn oauthFlow="redirect" appearance={authAppearance} routing="hash" forceRedirectUrl={returnUrl} signUpForceRedirectUrl={returnUrl} signUpUrl={`/join?identity=sign-up${destinationSuffix}`}/>:<><ExistingAccountRedirect next={next} card={card}/><SignUp oauthFlow="redirect" appearance={authAppearance} routing="hash" initialValues={initialValues} forceRedirectUrl={returnUrl} signInForceRedirectUrl={returnUrl} signInUrl={enrollmentSignInUrl(next,card)}/></>}</div>;
  return <div className="checkout-controls"><details className="referral-entry"><summary>Have a referral or offer code?</summary><label>Referral code<input value={referral} maxLength={32} autoCapitalize="characters" spellCheck={false} onChange={e=>{const code=e.target.value.toUpperCase();setReferral(code);try{sessionStorage.setItem("ssc_referral_code",code);}catch{}}} placeholder="Enter your code"/></label></details><label className="club-consent"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/><span>I agree to the <Link href="/membership/terms">membership terms</Link>. {annualMembership.renewalCopy}</span></label><button className="button club-wide" type="button" onClick={proceed} disabled={!accepted || pending}>{pending ? "Opening secure checkout…" : signedIn?"Continue to payment":card?"Continue to checkout":"Become a member"}<ArrowRight size={16}/></button><p className="club-small join-payment-note"><LockKeyhole size={12}/> Secure payment through Stripe.</p>{error && <p className="club-form-error" role="alert">{error}</p>}</div>;
}
