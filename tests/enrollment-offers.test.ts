import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EnrollmentOffersController,enrollmentCardOfferKey,saveEnrollmentCardOffer,restoreEnrollmentCardOffer,clearEnrollmentCardOffer,saveEnrollmentMembershipOffer,restoreEnrollmentOffers,type EnrollmentOffersContext,type EnrollmentOfferReply} from '../lib/enrollment-offers';
import {enrollmentCampaignKey} from '../lib/enrollment-campaign';
import {enrollmentReferralKey} from '../lib/enrollment-referral';
import {scannerMembershipQuote} from '../lib/membership-campaign-core';
import {membershipQuote} from '../lib/checkout-presentation';
const now=Date.parse('2026-12-10T18:00:00Z');
const context:EnrollmentOffersContext={signedIn:false,slugs:['launch-card'],subtotalCents:10000};
function storage(){const values=new Map<string,string>();return {getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);},removeItem:(key:string)=>{values.delete(key);}};}
const wait=()=>new Promise(resolve=>setTimeout(resolve,12));
function result(code:string,ctx:EnrollmentOffersContext):EnrollmentOfferReply{
 if(code==='SLAB10')return {ok:true,body:{...scannerMembershipQuote(now),requiresSignIn:!ctx.signedIn}};
 if(code==='FIRSTCARD')return {ok:true,body:{kind:'cards',code,discountCents:Math.min(2000,Math.floor(ctx.subtotalCents/10)),subtotalCents:ctx.subtotalCents,totalCents:ctx.subtotalCents-Math.min(2000,Math.floor(ctx.subtotalCents/10)),percentBps:1000,capCents:2000,revision:1,firstOrderOnly:true}};
 if(code==='FRIEND')return {ok:true,body:{code,...membershipQuote(2500,now)}};
 return {ok:false,body:{message:'This code is not available.'}};
}
function setup(request:(code:string,ctx:EnrollmentOffersContext,signal:AbortSignal)=>Promise<EnrollmentOfferReply>=async(code,ctx)=>result(code,ctx)){
 const saved=storage(),urls:string[]=[];let invalidations=0;
 const controller=new EnrollmentOffersController({mode:'live',now:()=>now,debounceMs:0,onInvalidate:()=>{invalidations++;},request,syncUrl:code=>{urls.push(code);}});
 return {controller,saved,urls,invalidations:()=>invalidations};
}

test('membership and card intents have separate mode-scoped storage; clearing either never removes the other',()=>{
 const saved=storage();saveEnrollmentMembershipOffer(saved,'live','SLAB10',now);saveEnrollmentCardOffer(saved,'live','FIRSTCARD');saveEnrollmentCardOffer(saved,'test','TESTCARD');
 assert.equal(restoreEnrollmentCardOffer(saved,'live'),'FIRSTCARD');assert.equal(restoreEnrollmentCardOffer(saved,'test'),'TESTCARD');assert.ok(saved.getItem(enrollmentCampaignKey('live')));
 clearEnrollmentCardOffer(saved,'live');assert.equal(restoreEnrollmentCardOffer(saved,'live'),'');assert.ok(saved.getItem(enrollmentCampaignKey('live')));
 saveEnrollmentCardOffer(saved,'live','FIRSTCARD');saveEnrollmentMembershipOffer(saved,'live','',now);assert.equal(restoreEnrollmentCardOffer(saved,'live'),'FIRSTCARD');
 assert.equal(saveEnrollmentCardOffer(saved,'live','SLAB10'),'');assert.equal(saved.getItem(enrollmentCardOfferKey('live')),null);
 saved.setItem('ssc_referral_code','OLD_TEST');assert.equal(restoreEnrollmentOffers(saved,'live',null,null,undefined,now).membershipCode,'');assert.equal(saved.getItem('ssc_referral_code'),null);
});

test('FIRSTCARD and SLAB10 coexist in either entry order and removal stays scoped',async()=>{
 for(const order of [['SLAB10','FIRSTCARD'],['FIRSTCARD','SLAB10']]){
  const {controller,saved}=setup();try{
   controller.start(saved,null,null,undefined,context);
   for(const code of order){controller.change(code);assert.equal(controller.getSnapshot().blocked,true);await wait();assert.equal(controller.getSnapshot().input,'');}
   const applied=controller.getSnapshot();assert.equal(applied.membership?.membershipCents,8900);assert.equal(applied.cardOffer?.discountCents,1000);assert.equal(applied.blocked,false);assert.equal(applied.hasMembershipIntent,true);assert.equal(applied.hasCardIntent,true);
   controller.removeCard();assert.equal(controller.getSnapshot().membership?.code,'SLAB10');assert.equal(controller.getSnapshot().cardOffer,null);assert.ok(saved.getItem(enrollmentCampaignKey('live')));
   controller.change('FIRSTCARD');await wait();controller.removeMembership();assert.equal(controller.getSnapshot().membership,null);assert.equal(controller.getSnapshot().cardOffer?.code,'FIRSTCARD');assert.equal(controller.getSnapshot().blocked,false);assert.equal(saved.getItem(enrollmentCampaignKey('live')),null);
  }finally{controller.dispose();}
 }
});

test('an explicit offer replaces saved affiliate intent while retaining a saved card promotion',async()=>{
 const {controller,saved}=setup();try{
  saveEnrollmentMembershipOffer(saved,'live','FRIEND',now);saveEnrollmentCardOffer(saved,'live','FIRSTCARD');
  controller.start(saved,'SLAB10',null,undefined,context);await wait();
  assert.equal(controller.getSnapshot().membership?.code,'SLAB10');assert.equal(controller.getSnapshot().cardOffer?.code,'FIRSTCARD');assert.equal(controller.getSnapshot().blocked,false);assert.equal(saved.getItem(enrollmentReferralKey('live')),null);
 }finally{controller.dispose();}
});

test('legacy ref FIRSTCARD migrates into the card slot, including alongside an explicit or saved SLAB10',async()=>{
 for(const explicit of [true,false]){
  const {controller,saved}=setup();try{
   if(!explicit)saved.setItem(enrollmentCampaignKey('live'),JSON.stringify({code:'SLAB10',at:now}));
   saved.setItem(enrollmentReferralKey('live'),'FIRSTCARD');controller.start(saved,explicit?'SLAB10':null,explicit?'FIRSTCARD':null,undefined,context);await wait();
   assert.equal(controller.getSnapshot().membership?.code,'SLAB10');assert.equal(controller.getSnapshot().cardOffer?.code,'FIRSTCARD');assert.equal(controller.getSnapshot().blocked,false);assert.equal(saved.getItem(enrollmentReferralKey('live')),null);assert.equal(saved.getItem(enrollmentCardOfferKey('live')),'FIRSTCARD');
  }finally{controller.dispose();}
 }
});

test('two membership codes from the URL require an explicit choice and never remove FIRSTCARD',async()=>{
 const {controller,saved}=setup();try{
  saveEnrollmentCardOffer(saved,'live','FIRSTCARD');controller.start(saved,'SLAB10','FRIEND',undefined,context);await wait();
  assert.equal(controller.getSnapshot().blocked,true);assert.match(controller.getSnapshot().status,/Choose SLAB10 or FRIEND/);assert.equal(controller.getSnapshot().cardOffer?.code,'FIRSTCARD');
  controller.change('FRIEND');await wait();assert.equal(controller.getSnapshot().membership?.code,'FRIEND');assert.equal(controller.getSnapshot().membership?.membershipCents,7400);assert.equal(controller.getSnapshot().cardOffer?.code,'FIRSTCARD');assert.equal(controller.getSnapshot().blocked,false);assert.match(controller.getSnapshot().status,/replaced SLAB10/);assert.equal(saved.getItem(enrollmentCampaignKey('live')),null);
 }finally{controller.dispose();}
});

test('unknown or failed input blocks checkout without discarding either applied scope; discard and retry are explicit',async()=>{
 let unavailable=true;const {controller,saved}=setup(async(code,ctx)=>code==='TEMP'&&unavailable?{ok:false,body:{message:'We couldn’t check your code. Try again.'}}:result(code==='TEMP'?'FIRSTCARD':code,ctx));
 try{
  controller.start(saved,'SLAB10','FIRSTCARD',undefined,context);await wait();controller.change('UNKNOWN');await wait();
  assert.equal(controller.getSnapshot().blocked,true);assert.equal(controller.getSnapshot().input,'UNKNOWN');assert.equal(controller.getSnapshot().membership?.code,'SLAB10');assert.equal(controller.getSnapshot().cardOffer?.code,'FIRSTCARD');
  controller.discardInput();assert.equal(controller.getSnapshot().blocked,false);
  controller.change('TEMP');await wait();assert.equal(controller.getSnapshot().blocked,true);unavailable=false;
  // A response for a different code cannot accidentally apply to this input.
  controller.retry();await wait();assert.equal(controller.getSnapshot().input,'TEMP');assert.equal(controller.getSnapshot().blocked,true);controller.discardInput();
 }finally{controller.dispose();}
});

test('sign-in revalidation never exposes a guest campaign and preserves consent for the same verified quote',async()=>{
 let complete:((reply:EnrollmentOfferReply)=>void)|undefined;
 const {controller,saved,invalidations}=setup(async(code,ctx)=>ctx.signedIn?new Promise(resolve=>{complete=resolve;}):result(code,ctx));
 try{
  saveEnrollmentMembershipOffer(saved,'live','SLAB10',now);controller.start(saved,'SLAB10',null,undefined,context);await wait();assert.equal(invalidations(),0);assert.equal(controller.getSnapshot().membership?.requiresSignIn,true);
  controller.setContext({...context,signedIn:true});assert.equal(controller.getSnapshot().membership,null);assert.equal(controller.getSnapshot().blocked,true);
  complete!({ok:true,body:{...scannerMembershipQuote(now),requiresSignIn:false}});await wait();assert.equal(controller.getSnapshot().membership?.requiresSignIn,false);assert.equal(controller.getSnapshot().blocked,false);assert.equal(invalidations(),0);
 }finally{controller.dispose();}
});

test('changed card quotes invalidate prior consent once, while identical context and membership quotes do not loop',async()=>{
 let requests=0;const {controller,saved,invalidations}=setup(async(code,ctx)=>{requests++;return result(code,ctx);});
 try{
  saveEnrollmentMembershipOffer(saved,'live','SLAB10',now);saveEnrollmentCardOffer(saved,'live','FIRSTCARD');controller.start(saved,null,null,undefined,context);await wait();assert.equal(requests,2);assert.equal(invalidations(),0);
  controller.setContext({...context});await wait();assert.equal(requests,2);
  controller.setContext({...context,subtotalCents:20000,slugs:['launch-card','launch-second']});assert.equal(controller.getSnapshot().blocked,true);assert.equal(controller.getSnapshot().cardOffer,null);await wait();assert.equal(controller.getSnapshot().cardOffer?.discountCents,2000);assert.equal(controller.getSnapshot().membership?.membershipCents,8900);assert.equal(invalidations(),1);assert.equal(requests,4);
 }finally{controller.dispose();}
});

test('rejected membership intent stays blocked until explicit removal, with the fallback price and card promotion retained',async()=>{
 const {controller,saved,invalidations}=setup();try{
  controller.start(saved,'SLAB10','FIRSTCARD',undefined,context);await wait();controller.rejectMembership('SLAB10 has ended. Remove the offer to continue.',membershipQuote(0,now));
  assert.equal(controller.getSnapshot().membership,null);assert.equal(controller.getSnapshot().hasMembershipIntent,true);assert.equal(controller.getSnapshot().fallbackQuote?.membershipCents,9900);assert.equal(controller.getSnapshot().cardOffer?.code,'FIRSTCARD');assert.equal(controller.getSnapshot().blocked,true);assert.ok(invalidations()>0);
  controller.retry();await wait();assert.equal(controller.getSnapshot().membership,null);assert.equal(controller.getSnapshot().blocked,true);
  controller.removeMembership();assert.equal(controller.getSnapshot().hasMembershipIntent,false);assert.equal(controller.getSnapshot().blocked,false);assert.equal(controller.getSnapshot().cardOffer?.code,'FIRSTCARD');assert.equal(controller.getSnapshot().fallbackQuote?.membershipCents,9900);
 }finally{controller.dispose();}
});

test('a canceled validation cannot resurrect a removed code or overwrite a newer same-code choice',async()=>{
 const pending:{code:string;context:EnrollmentOffersContext;resolve:(reply:EnrollmentOfferReply)=>void}[]=[];
 const {controller,saved}=setup((code,ctx,signal)=>new Promise((resolve,reject)=>{pending.push({code,context:ctx,resolve});signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true});}));
 try{
  saveEnrollmentCardOffer(saved,'live','FIRSTCARD');controller.start(saved,null,null,undefined,context);assert.equal(pending.length,1);controller.removeCard();pending[0].resolve(result('FIRSTCARD',context));await wait();assert.equal(controller.getSnapshot().cardOffer,null);assert.equal(controller.getSnapshot().hasCardIntent,false);
  controller.change('SLAB10');await wait();assert.equal(pending.length,2);controller.change('SLAB10');await wait();assert.equal(pending.length,3);pending[2].resolve(result('SLAB10',context));await wait();assert.equal(controller.getSnapshot().membership?.code,'SLAB10');assert.equal(controller.getSnapshot().blocked,false);assert.doesNotMatch(controller.getSnapshot().status,/aborted/);
 }finally{controller.dispose();}
});

test('invalid first-party URLs remain blocked rather than becoming affiliate attribution',async()=>{
 const {controller,saved,urls}=setup();try{
  controller.start(saved,'FRIEND',null,undefined,context);assert.equal(controller.getSnapshot().blocked,true);controller.change('FIRSTCARD');await wait();assert.equal(controller.getSnapshot().membership,null);assert.equal(controller.getSnapshot().hasMembershipIntent,true);assert.equal(controller.getSnapshot().blocked,true);assert.deepEqual(urls,[]);controller.removeMembership();assert.equal(controller.getSnapshot().blocked,false);assert.deepEqual(urls,['']);
 }finally{controller.dispose();}
});


test('a saved card promotion stays dormant for standalone membership and revalidates when cards are added',async()=>{
 const requests:string[]=[];const {controller,saved}=setup(async(code,ctx)=>{requests.push(code);return code==='FIRSTCARD'&&!ctx.slugs.length?{ok:false,body:{message:'Add a card to your bag before applying this code.'}}:result(code,ctx);});
 try{
  saveEnrollmentCardOffer(saved,'live','FIRSTCARD');controller.start(saved,'SLAB10',null,undefined,{...context,slugs:[],subtotalCents:0});await wait();
  assert.deepEqual(requests,['SLAB10']);assert.equal(controller.getSnapshot().membership?.membershipCents,8900);assert.equal(controller.getSnapshot().cardOffer,null);assert.equal(controller.getSnapshot().blocked,false);assert.doesNotMatch(controller.getSnapshot().status,/Add a card|Checking/);assert.equal(restoreEnrollmentCardOffer(saved,'live'),'FIRSTCARD');
  controller.setContext(context);assert.equal(controller.getSnapshot().blocked,true);await wait();
  assert.deepEqual(requests,['SLAB10','SLAB10','FIRSTCARD']);assert.equal(controller.getSnapshot().membership?.membershipCents,8900);assert.equal(controller.getSnapshot().cardOffer?.discountCents,1000);assert.equal(controller.getSnapshot().blocked,false);
  controller.setContext({...context,slugs:[],subtotalCents:0});await wait();assert.equal(controller.getSnapshot().cardOffer,null);assert.equal(controller.getSnapshot().blocked,false);assert.equal(restoreEnrollmentCardOffer(saved,'live'),'FIRSTCARD');
 }finally{controller.dispose();}
});

test('manually entering a card code without cards shows a removable error without applying it to membership',async()=>{
 const {controller,saved}=setup(async(code,ctx)=>code==='FIRSTCARD'&&!ctx.slugs.length?{ok:false,body:{message:'Add a card to your bag before applying this code.'}}:result(code,ctx));
 try{
  saveEnrollmentCardOffer(saved,'live','FIRSTCARD');controller.start(saved,'SLAB10',null,undefined,{...context,slugs:[],subtotalCents:0});await wait();controller.change('FIRSTCARD');await wait();
  assert.equal(controller.getSnapshot().blocked,true);assert.equal(controller.getSnapshot().input,'FIRSTCARD');assert.match(controller.getSnapshot().status,/Add a card/);assert.equal(controller.getSnapshot().membership?.membershipCents,8900);assert.equal(controller.getSnapshot().cardOffer,null);
  controller.discardInput();assert.equal(controller.getSnapshot().blocked,false);assert.equal(restoreEnrollmentCardOffer(saved,'live'),'FIRSTCARD');
 }finally{controller.dispose();}
});
