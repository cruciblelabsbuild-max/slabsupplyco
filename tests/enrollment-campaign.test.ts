import {test} from 'node:test';
import assert from 'node:assert/strict';
import {enrollmentCampaignKey,restoreEnrollmentCode,saveEnrollmentCode} from '../lib/enrollment-campaign';
import {enrollmentReferralKey} from '../lib/enrollment-referral';
import {enrollmentConsent,enrollmentConsentMatchesQuote,hasRecentEnrollmentConsent} from '../lib/enrollment-consent';
import {scannerMembershipQuote} from '../lib/membership-campaign-core';
import {enrollmentAuthDestination,enrollmentSignInUrl,restoredEnrollmentSignIn} from '../lib/enrollment-sign-in';
import {memberArrivalDestination} from '../lib/member-arrival';
const now=Date.parse('2026-12-10T18:00:00Z');
function storage(){const values=new Map<string,string>();return {getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);},removeItem:(key:string)=>{values.delete(key);}};}
test('campaign and referral intent stay separate, explicit choices replace prior offers, and clearing cannot restore old codes',()=>{
 const saved=storage();saveEnrollmentCode(saved,'live','FRIEND',now);
 assert.deepEqual(restoreEnrollmentCode(saved,'live','SLAB10',null,now),{code:'SLAB10',conflict:false});assert.equal(saved.getItem(enrollmentReferralKey('live')),null);
 assert.ok(saved.getItem(enrollmentCampaignKey('live')));assert.deepEqual(restoreEnrollmentCode(saved,'test',null,null,now),{code:'',conflict:false});
 assert.deepEqual(restoreEnrollmentCode(saved,'live',null,null,now+1000),{code:'SLAB10',conflict:false});
 assert.deepEqual(restoreEnrollmentCode(saved,'live',null,'FRIEND',now),{code:'FRIEND',conflict:false});assert.equal(saved.getItem(enrollmentCampaignKey('live')),null);
 assert.deepEqual(restoreEnrollmentCode(saved,'live','SLAB10','FRIEND',now),{code:'',conflict:true});
 saveEnrollmentCode(saved,'live','SLAB10',now);saveEnrollmentCode(saved,'live','',now);assert.deepEqual(restoreEnrollmentCode(saved,'live',null,null,now),{code:'',conflict:false});
 saveEnrollmentCode(saved,'live','SLAB10',now);assert.deepEqual(restoreEnrollmentCode(saved,'live',null,null,now+1800000),{code:'',conflict:false});
});
test('offer-specific consent cannot pay a higher base quote or a changed/expired campaign without renewed approval',()=>{
 const campaign=scannerMembershipQuote(now),consent=enrollmentConsent(campaign,now),ordinary=enrollmentConsent(undefined,now);
 assert.equal(hasRecentEnrollmentConsent(consent,now+1000),true);assert.equal(enrollmentConsentMatchesQuote(consent,campaign,now+1000),true);
 assert.equal(enrollmentConsentMatchesQuote(ordinary,campaign,now+1000),false);assert.equal(enrollmentConsentMatchesQuote(consent,undefined,now+1000),false);
 assert.equal(enrollmentConsentMatchesQuote(consent,{...campaign,membershipCents:9900},now+1000),false);assert.equal(enrollmentConsentMatchesQuote(consent,{...campaign,termsVersion:'different'},now+1000),false);
 assert.equal(hasRecentEnrollmentConsent({...consent,at:campaign.expiresAt-1000},campaign.expiresAt),false);
 assert.equal(hasRecentEnrollmentConsent({...consent,membershipCents:9900},now),false);
});
test('campaign intent survives standalone/bag sign-in and membership arrival without becoming affiliate attribution',()=>{
 assert.equal(enrollmentSignInUrl(undefined,undefined,'SLAB10'),'/sign-in?checkout=continue&offer=SLAB10');
 assert.equal(enrollmentAuthDestination('trades',undefined,'SLAB10'),'/join?checkout=continue&next=trades&offer=SLAB10');
 assert.equal(enrollmentAuthDestination(undefined,'bag','SLAB10'),'/member-entry?checkout=continue&bag=1&offer=SLAB10');
 const resumed=restoredEnrollmentSignIn({enrollment:true,offerCode:'SLAB10',at:now},'/sign-in/factor-one',now+1000);
 assert.equal(resumed?.offerCode,'SLAB10');
 assert.equal(memberArrivalDestination({enrollment:true,activeMembership:false,offerCode:'SLAB10'}),'/join?checkout=continue&offer=SLAB10');
 assert.equal(memberArrivalDestination({enrollment:true,activeMembership:false,card:'bag',offerCode:'SLAB10'}),'/checkout?bag=1&continue=1&offer=SLAB10');
 assert.equal(enrollmentSignInUrl(undefined,undefined,'https://elsewhere.test'),'/sign-in?checkout=continue');
});

test('resumed consent keeps the exact quoted membership amount when a referral or base quote changes',()=>{
 const consent=enrollmentConsent(undefined,now,7400);
 assert.equal(enrollmentConsentMatchesQuote(consent,undefined,now+1000,7400),true);
 assert.equal(enrollmentConsentMatchesQuote(consent,undefined,now+1000,9900),false);
 assert.equal(enrollmentConsentMatchesQuote(enrollmentConsent(undefined,now),undefined,now+1000,9900),true);
 assert.equal(enrollmentConsentMatchesQuote(enrollmentConsent(undefined,now),undefined,now+1000,7400),false);
});
