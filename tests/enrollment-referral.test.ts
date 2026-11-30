import {test} from 'node:test';
import assert from 'node:assert/strict';
import {enrollmentReferralKey,restoreEnrollmentReferral,saveEnrollmentReferral} from '../lib/enrollment-referral';
function storage(initial:Record<string,string>={}){const values=new Map(Object.entries(initial));return {getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);},removeItem:(key:string)=>{values.delete(key);}};}
test('old unscoped test attribution is discarded rather than carried into real signup',()=>{
 const saved=storage({ssc_referral_code:'SLABJONATHAN'});
 assert.equal(restoreEnrollmentReferral(saved,'live',null),'');assert.equal(saved.getItem('ssc_referral_code'),null);assert.equal(saved.getItem(enrollmentReferralKey('live')),null);
});
test('test and live offers remain separate across OAuth returns',()=>{
 const saved=storage();saveEnrollmentReferral(saved,'test','SLABJONATHAN');
 assert.equal(restoreEnrollmentReferral(saved,'live',null),'');assert.equal(restoreEnrollmentReferral(saved,'test',null),'SLABJONATHAN');
 saveEnrollmentReferral(saved,'live','FOUNDERS');assert.equal(restoreEnrollmentReferral(saved,'live',null),'FOUNDERS');assert.equal(restoreEnrollmentReferral(saved,'test',null),'SLABJONATHAN');
});
test('explicit invite links override stored attribution and clearing never restores a previous code',()=>{
 const saved=storage();saveEnrollmentReferral(saved,'live','OLD');assert.equal(restoreEnrollmentReferral(saved,'live',' new-code '),'NEW-CODE');
 saveEnrollmentReferral(saved,'live','');assert.equal(restoreEnrollmentReferral(saved,'live',null),'');assert.equal(saved.getItem(enrollmentReferralKey('live')),null);
});
