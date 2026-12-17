"use client";
import {useEffect,useMemo,useSyncExternalStore} from 'react';
import {EnrollmentOffersController,enrollmentOffersContextKey,type OfferMode} from '../../lib/enrollment-offers';
export type {CodeQuote} from '../../lib/enrollment-offers';
import type {MembershipPlan} from '../../lib/membership-plan';
import type {MembershipQuote} from '../../lib/checkout-presentation';
export function useEnrollmentOffers({mode,signedIn,initialOfferCode,slugs,subtotalCents,onInvalidate,plan='annual'}:{mode:OfferMode;plan?:MembershipPlan;signedIn:boolean;initialOfferCode?:string;slugs:string[];subtotalCents:number;onInvalidate:()=>void}){
 const controller=useMemo(()=>new EnrollmentOffersController({mode,onInvalidate,request:async(code,context,signal)=>{const response=await fetch('/api/membership/offer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,plan:context.plan||'annual',...(context.slugs.length?{slugs:context.slugs}:{})}),signal});return {ok:response.ok,body:await response.json()};},syncUrl:code=>{const url=new URL(window.location.href);url.searchParams.delete('offer');url.searchParams.delete('ref');if(code==='SLAB10')url.searchParams.set('offer',code);else if(code)url.searchParams.set('ref',code);try{window.history.replaceState(window.history.state,'',url);}catch{/* Saved intents still work when URL changes are restricted. */}}}),[mode,onInvalidate]);
 const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot,controller.getSnapshot),slugsKey=JSON.stringify(slugs);
 const storage=useMemo(()=>{const memory=new Map<string,string>();return {getItem(key:string){try{return window.sessionStorage.getItem(key)??memory.get(key)??null;}catch{return memory.get(key)??null;}},setItem(key:string,value:string){memory.set(key,value);try{window.sessionStorage.setItem(key,value);}catch{}},removeItem(key:string){memory.delete(key);try{window.sessionStorage.removeItem(key);}catch{}}};},[]);
 useEffect(()=>{const params=new URLSearchParams(window.location.search);controller.start(storage,params.get('offer'),params.get('ref'),initialOfferCode,{signedIn,slugs:JSON.parse(slugsKey),subtotalCents,plan});return()=>controller.dispose();
 // Restoring intent is tied to this controller; later sign-in and bag changes revalidate its existing slots.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[controller,storage]);
 useEffect(()=>{controller.setContext({signedIn,slugs:JSON.parse(slugsKey),subtotalCents,plan});},[controller,signedIn,slugsKey,subtotalCents,plan]);
 // A guest campaign quote is never usable during the render before the sign-in effect revalidates it.
 const membership=state.membership&&state.membership.plan===plan&&!(signedIn&&state.membership.requiresSignIn)?state.membership:null;
 const cardOffer=state.cardOffer?.subtotalCents===subtotalCents?state.cardOffer:null;
 return {...state,membership,cardOffer,blocked:state.blocked||state.contextKey!==enrollmentOffersContextKey({signedIn,slugs,subtotalCents,plan})||!!state.membership&&!membership||!!state.cardOffer&&!cardOffer,change:controller.change,retry:controller.retry,discardInput:controller.discardInput,removeMembership:controller.removeMembership,removeCard:controller.removeCard,rejectMembership:controller.rejectMembership as (message:string,quote?:MembershipQuote)=>void};
}
export default useEnrollmentOffers;
