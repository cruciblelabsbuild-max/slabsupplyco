"use client";
import type {MembershipPlan} from "../../lib/membership-plan";
import {priceSessionHeaders} from "../../lib/price-check-session";
import {cardDiscountPlan} from "../../lib/price-check-core";
import {saveEnrollmentReferral} from "../../lib/enrollment-referral";
import {saveEnrollmentCampaign} from "../../lib/enrollment-campaign";
import {clearEnrollmentCardOffer} from "../../lib/enrollment-offers";
import CardOfferEntry,{useCardOffer} from "./CardOfferEntry";
import CheckoutButton from "./CheckoutButton";
import BagMembershipRow from "./BagMembershipRow";
import {trackMeta} from "../../lib/meta/client";
import CheckoutReturnStatus from "./CheckoutReturnStatus";
import Link from "next/link";
import {creditPayment} from "../../lib/credit-math";
import {bagTotals} from "../../lib/bag";
import {useEffect,useRef,useState,useSyncExternalStore} from "react";
import {useRouter} from "next/navigation";
import {useBag,BagItems,BagSummary,PriceCheckExpiry} from "./BagProvider";
import {ArrowRight} from "lucide-react";
export function BagCheckoutButton({active,autoContinue=false,mode="test"}:{active:boolean;autoContinue?:boolean;mode?:"test"|"live"}){
 const [availableCredit,setAvailableCredit]=useState<number|null>(null),[useCredit,setUseCredit]=useState(true);const requestId=useRef(crypto.randomUUID());
 const bag=useBag(),[pending,setPending]=useState(false),[error,setError]=useState("");const started=useRef(false),router=useRouter();
 const checkoutRequest=useRef<AbortController|null>(null);
 useEffect(()=>()=>{checkoutRequest.current?.abort();started.current=false;},[]);
 const bagKey=bag.slugs.join(",");
 useEffect(()=>{if(!active)return;let canceled=false;void fetch("/api/account/credit",{cache:"no-store"}).then(async r=>{if(!r.ok)throw Error();const data=await r.json() as {availableCents:number};if(!canceled)setAvailableCredit(data.availableCents);}).catch(()=>{if(!canceled)setError("We couldn’t check your credit balance. Refresh to try again.");});return()=>{canceled=true;};},[active,bagKey]);
 const standard=bagTotals(bag.slugs,bag.standardPrices,bag.selection),gross=standard.memberCents,offer=useCardOffer(mode,bag.slugs,gross);
 const plan=cardDiscountPlan(standard.cards,bag.priceChecks,offer.applied),total=plan.totalCents;
 const {setCardPromotion}=bag;
 useEffect(()=>{setCardPromotion(offer.applied);return()=>setCardPromotion(null);},[offer.applied,setCardPromotion]);const applied=creditPayment(total,availableCredit||0,useCredit).creditCents;const fullyCovered=total>0&&applied===total;
 async function checkout(){checkoutRequest.current?.abort();const request=new AbortController();checkoutRequest.current=request;setPending(true);setError("");try{
  const response=await fetch("/api/cards/checkout",{method:"POST",headers:{"Content-Type":"application/json",...priceSessionHeaders()},signal:request.signal,body:JSON.stringify({slugs:bag.slugs,useCredit,expectedCardCents:total,...(offer.applied?{cardOfferCode:offer.applied.code}:{}),requestId:requestId.current})});
  const result=await response.json() as {url?:string;message?:string;checkoutEventId?:string;code?:string};
  if(request.signal.aborted)return;
  if(response.status===401||(response.status===400&&(result.code==="MEMBERSHIP_REQUIRED"||result.message==="Confirm the membership renewal terms."))){router.push(response.status===401?"/checkout?bag=1&identity=sign-in":"/checkout?bag=1");return;}
  if(!response.ok||!result.url)throw Error(result.message||"Checkout could not open.");
  const url=new URL(result.url);if(!(url.origin===window.location.origin&&url.pathname==="/account/orders")&&(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com"))throw Error("Checkout could not open.");if(url.hostname==='checkout.stripe.com')trackMeta('InitiateCheckout',{value:(total-applied)/100,currency:'USD',num_items:bag.slugs.length},result.checkoutEventId||crypto.randomUUID());window.location.assign(url.toString());
 }catch(error){if(request.signal.aborted)return;setError(error instanceof Error?error.message:"Please try again.");setPending(false);await bag.refresh();}}
 useEffect(()=>{if(autoContinue&&active&&offer.restored&&!offer.blocked&&!bag.priceCheckExpired&&bag.stockReady&&availableCredit!==null&&!fullyCovered&&bag.slugs.length&&!started.current){started.current=true;const url=new URL(window.location.href);url.searchParams.delete('continue');window.history.replaceState(window.history.state,'',url);void checkout();}
 // The authenticated return consumes this checkout intent once after the bag loads.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[autoContinue,active,bag.slugs.length,availableCredit,fullyCovered,offer.restored,offer.blocked,offer.applied?.code,bag.priceCheckExpired,bag.stockReady]);
 return <><PriceCheckExpiry/><BagSummary standard={!!plan.promo}/>{offer.applied&&<dl className="bag-totals"><div className="bag-savings"><dt className="checkout-promotion-label"><span>Promotion · {offer.applied.code}</span><button type="button" className="checkout-promotion-remove" aria-label={`Remove promotion ${offer.applied.code}`} onClick={()=>offer.change("")}>Remove</button></dt><dd>−{new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format((plan.promo?.discountCents||0)/100)}</dd></div><div className="bag-total"><dt>Today’s total</dt><dd>{new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(total/100)}</dd></div></dl>}{!offer.applied&&<div className="bag-enrollment bag-card-offer-entry"><CardOfferEntry offer={offer}/></div>}{active&&availableCredit!==null&&availableCredit>0&&<div className="bag-credit"><label className="club-consent"><input type="checkbox" checked={useCredit} onChange={e=>setUseCredit(e.target.checked)}/><span>Use store credit · {new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(applied/100)}</span></label><p className="club-small">{new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format((total-applied)/100)} due{fullyCovered?" · No card payment needed":""}</p>{fullyCovered&&<Link className="club-text-link" href="/account/profile#shipping">Confirm shipping address</Link>}</div>}{active?<button className="button club-wide" type="button" onClick={()=>void checkout()} disabled={pending||!bag.slugs.length||availableCredit===null||!offer.restored||offer.blocked||bag.priceCheckExpired||!bag.stockReady}>{pending?"Preparing your order…":fullyCovered?"Place order with credit":"Checkout"}<ArrowRight size={16}/></button>:<Link className="button club-wide" href="/checkout?bag=1">Continue to checkout<ArrowRight size={16}/></Link>}{error&&<p className="club-form-error" role="alert">{error}</p>}</>;
}
const subscribeHydration=()=>()=>{};
export default function BagCheckout({active,autoContinue=false,canceled,initialSlug,signedIn=false,ready=true,mode="test",identity,initialOfferCode,initialPlan}:{initialPlan?:MembershipPlan;active:boolean;autoContinue?:boolean;canceled?:string;initialSlug?:string;signedIn?:boolean;ready?:boolean;mode?:"test"|"live";identity?:"sign-in"|"sign-up";initialOfferCode?:string}){
 const bag=useBag();
 useEffect(()=>{if(initialSlug)bag.seed(initialSlug);},[initialSlug,bag.seed]);
 const hydrated=useSyncExternalStore(subscribeHydration,()=>true,()=>false);
 return <section className="section-shell bag-checkout-page"><header className="bag-page-heading"><p className="eyebrow">Your selection</p><h1>Your bag.</h1></header><CheckoutReturnStatus id={canceled}/>{!hydrated?<div className="bag-page-placeholder" aria-hidden="true"/>:bag.slugs.length?<div className="bag-checkout-layout"><div className="bag-checkout-selection"><BagItems/><BagMembershipRow included={!active&&(signedIn||identity!=="sign-in")}/></div><div className="bag-checkout-summary"><aside><h2 className="bag-summary-heading">Order summary</h2><>{active?<BagCheckoutButton active mode={mode} autoContinue={!canceled&&autoContinue}/>:<CheckoutButton key={`${identity||"enroll"}-${initialPlan||"annual"}`} initialPlan={initialPlan} initialOfferCode={initialOfferCode} bagCheckout mode={mode} ready={ready} signedIn={signedIn} card="bag" autoContinue={!canceled&&autoContinue} identity={identity}/>}</></aside><Link className="club-text-link" href="/shop">Keep browsing</Link></div></div>:<div className="club-empty"><h2>Find your next card.</h2><Link className="button" href="/shop">Browse member deals<ArrowRight size={16}/></Link></div>}</section>;
}
export function JoinBagSummary(){const bag=useBag();return bag.slugs.length?<div className="join-bag-summary"><BagItems/><BagSummary/></div>:null;}
export function ClearPurchasedBag({slugs,mode}:{slugs:string[];mode?:"test"|"live"}){const {removePurchased}=useBag();const key=slugs.join(",");useEffect(()=>{if(key){removePurchased(key.split(","));if(mode)try{saveEnrollmentReferral(sessionStorage,mode,"");saveEnrollmentCampaign(sessionStorage,mode,null);clearEnrollmentCardOffer(sessionStorage,mode);}catch{}}
 // Only the confirmed server-owned purchase snapshot can clear purchased cards.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key,mode]);return null;}
