import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EnrollmentOffersController,enrollmentOffersContextKey,type EnrollmentOffersContext,type EnrollmentOfferReply} from '../lib/enrollment-offers';
import {membershipQuote} from '../lib/checkout-presentation';
import {scannerMembershipQuote} from '../lib/membership-campaign-core';
const now=Date.parse('2026-12-17T18:00:00Z');
const annual:EnrollmentOffersContext={signedIn:true,slugs:['one-card'],subtotalCents:10000,plan:'annual'};
const monthly={...annual,plan:'monthly' as const};
const wait=()=>new Promise(resolve=>setTimeout(resolve,10));
function storage(){const values=new Map<string,string>();return {getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);},removeItem:(key:string)=>{values.delete(key);}};}
function reply(code:string,context:EnrollmentOffersContext):EnrollmentOfferReply{
 if(code==='FIRSTCARD')return {ok:true,body:{kind:'cards',code,discountCents:1000,subtotalCents:context.subtotalCents,totalCents:context.subtotalCents-1000,percentBps:1000,capCents:2000,revision:1,firstOrderOnly:true}};
 if(code==='SLAB10'&&context.plan==='monthly')return {ok:false,body:{message:'This code applies to Annual membership.',quote:membershipQuote(0,now,'monthly')}};
 if(code==='SLAB10')return {ok:true,body:{...scannerMembershipQuote(now),requiresSignIn:false}};
 return {ok:false,body:{message:'This code is not available.'}};
}
function setup(request:(code:string,context:EnrollmentOffersContext,signal:AbortSignal)=>Promise<EnrollmentOfferReply>=async(code,context)=>reply(code,context)){
 let invalidations=0;const saved=storage();
 const controller=new EnrollmentOffersController({mode:'test',now:()=>now,debounceMs:0,request,onInvalidate:()=>{invalidations++;}});
 return {controller,saved,invalidations:()=>invalidations};
}

test('changing plan invalidates consent and annual membership codes without losing the card promotion',async()=>{
 const {controller,saved,invalidations}=setup();try{
  controller.start(saved,null,null,undefined,annual);
  controller.change('SLAB10');await wait();controller.change('FIRSTCARD');await wait();
  assert.equal(controller.getSnapshot().membership?.membershipCents,8900);assert.equal(controller.getSnapshot().cardOffer?.code,'FIRSTCARD');
  const before=invalidations();controller.setContext(monthly);
  assert.equal(controller.getSnapshot().membership,null);assert.equal(controller.getSnapshot().blocked,true);assert.ok(invalidations()>before);
  await wait();const changed=controller.getSnapshot();
  assert.equal(changed.membership,null);assert.equal(changed.cardOffer?.code,'FIRSTCARD');assert.match(changed.status,/Annual membership/);assert.equal(changed.fallbackQuote?.plan,'monthly');
  controller.removeMembership();assert.equal(controller.getSnapshot().blocked,false);assert.equal(controller.getSnapshot().cardOffer?.code,'FIRSTCARD');
 }finally{controller.dispose();}
});

test('switching back to Annual revalidates its existing code and preserves card intent',async()=>{
 const {controller,saved}=setup();try{
  controller.start(saved,null,null,undefined,annual);controller.change('SLAB10');await wait();controller.change('FIRSTCARD');await wait();
  controller.setContext(monthly);await wait();controller.setContext(annual);await wait();
  assert.equal(controller.getSnapshot().membership?.plan,'annual');assert.equal(controller.getSnapshot().membership?.membershipCents,8900);
  assert.equal(controller.getSnapshot().cardOffer?.code,'FIRSTCARD');assert.equal(controller.getSnapshot().blocked,false);
 }finally{controller.dispose();}
});

test('a late annual quote cannot apply after Monthly is selected',async()=>{
 let complete:((value:EnrollmentOfferReply)=>void)|undefined;
 const {controller,saved}=setup(async(code,context)=>context.plan==='annual'?new Promise(resolve=>{complete=resolve;}):reply(code,context));
 try{
  controller.start(saved,null,null,undefined,annual);controller.change('SLAB10');await wait();
  controller.setContext(monthly);await wait();complete!({ok:true,body:{...scannerMembershipQuote(now),requiresSignIn:false}});await wait();
  assert.equal(controller.getSnapshot().membership,null);assert.equal(controller.getSnapshot().blocked,true);assert.match(controller.getSnapshot().status,/Annual membership/);
 }finally{controller.dispose();}
});

test('the offer context distinguishes billing plans and rejects an incorrectly scoped server quote',async()=>{
 assert.notEqual(enrollmentOffersContextKey(annual),enrollmentOffersContextKey(monthly));
 const {controller,saved}=setup(async code=>({ok:true,body:{...scannerMembershipQuote(now),code,requiresSignIn:false}}));
 try{controller.start(saved,null,null,undefined,monthly);controller.change('SLAB10');await wait();assert.equal(controller.getSnapshot().membership,null);assert.equal(controller.getSnapshot().blocked,true);assert.match(controller.getSnapshot().status,/Annual membership/);}finally{controller.dispose();}
});


test('a mislabeled monthly membership-code quote is rejected while card-only codes stay eligible',async()=>{
 const {controller,saved}=setup(async(code,context)=>code==='SLAB10'?{ok:true,body:{...membershipQuote(0,now,'monthly'),code}}:reply(code,context));
 try{
  controller.start(saved,null,null,undefined,monthly);controller.change('SLAB10');await wait();
  assert.equal(controller.getSnapshot().membership,null);assert.match(controller.getSnapshot().status,/Annual membership/);assert.equal(controller.getSnapshot().blocked,true);
  controller.discardInput();controller.change('FIRSTCARD');await wait();assert.equal(controller.getSnapshot().cardOffer?.code,'FIRSTCARD');assert.equal(controller.getSnapshot().blocked,false);
 }finally{controller.dispose();}
});
