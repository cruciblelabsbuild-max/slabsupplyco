"use client";
import {membershipPlanQuery,parseMembershipPlan,type MembershipPlan} from "../../lib/membership-plan";
import {enrollmentOfferQuery,scannerOfferCode} from "../../lib/enrollment-campaign";
import {useEffect,useState} from "react";
import {usePathname} from "next/navigation";
import AuthCompletionBridge from "./AuthCompletionBridge";
import {cardQuery} from "../../lib/card-intent";
import {SignIn} from "@clerk/nextjs";
import {enrollmentAuthDestination,restoredEnrollmentSignIn} from "../../lib/enrollment-sign-in";
import {authAppearance} from "./auth-appearance";
export default function MemberSignIn({next,enrollment=false,card,emailDestination,offerCode,plan}:{next:"home"|"trades";enrollment?:boolean;card?:string;emailDestination?:string;offerCode?:string;plan?:MembershipPlan}){
 const path=usePathname();
 const [resume,setResume]=useState<ReturnType<typeof restoredEnrollmentSignIn>>(null),[intentReady,setIntentReady]=useState(false);
 useEffect(()=>{let canceled=false;let saved:ReturnType<typeof restoredEnrollmentSignIn>=null;
  try{if(path==='/sign-in'){if(enrollment){saved={enrollment:true,next,card,...(scannerOfferCode(offerCode)?{offerCode:'SLAB10'}:{}),...(plan?{plan}:{})};sessionStorage.setItem('ssc_sign_in_enrollment',JSON.stringify({...saved,at:Date.now()}));}else sessionStorage.removeItem('ssc_sign_in_enrollment');}else saved=restoredEnrollmentSignIn(JSON.parse(sessionStorage.getItem('ssc_sign_in_enrollment')||'null'),path);}catch{}
  queueMicrotask(()=>{if(!canceled){setResume(saved);setIntentReady(true);}});return()=>{canceled=true;};
 },[path,enrollment,next,card,offerCode,plan]);
 const activeEnrollment=enrollment||!!resume,activeCard=card||resume?.card,activeOffer=scannerOfferCode(offerCode)||resume?.offerCode,activePlan=plan||parseMembershipPlan(resume?.plan)||undefined;
 const [tradeIntent,setTradeIntent]=useState(next==="trades");
 useEffect(()=>{let mounted=true;try{if(next==="trades"){sessionStorage.setItem("ssc_sign_in_destination",JSON.stringify({next,at:Date.now()}));}else if(path==="/sign-in")sessionStorage.removeItem("ssc_sign_in_destination");else {const saved=JSON.parse(sessionStorage.getItem("ssc_sign_in_destination")||"null");if(saved?.next==="trades"&&Date.now()-saved.at<600000)queueMicrotask(()=>{if(mounted)setTradeIntent(true);});}}catch{/* Default destination remains member home. */}return()=>{mounted=false;};},[next,path]);
 const destination=(emailDestination?`/member-entry?emailTo=${encodeURIComponent(emailDestination)}`:null)||(activeEnrollment ? enrollmentAuthDestination(tradeIntent||resume?.next==="trades"?"trades":undefined,activeCard,activeOffer,activePlan) : tradeIntent?"/member-entry?next=trades":"/member-entry");
 if(path.startsWith('/sign-in/')&&!intentReady)return <p role="status">Loading secure sign-in…</p>;
 return <>{(!activeEnrollment||!!activeCard||!!emailDestination)&&<AuthCompletionBridge destination={destination}/>}<SignIn oauthFlow="redirect" routing="path" path="/sign-in" signUpUrl={`${tradeIntent?"/join?next=trades":"/join?identity=sign-up"}${cardQuery(activeCard)}${enrollmentOfferQuery(activeOffer)}${membershipPlanQuery(activePlan)}`} forceRedirectUrl={destination} signUpForceRedirectUrl={destination} appearance={authAppearance}/></>;
}
