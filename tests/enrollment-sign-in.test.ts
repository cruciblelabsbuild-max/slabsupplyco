import { test } from "node:test";
import assert from "node:assert/strict";
import { enrollmentSignInUrl, existingAccountError } from "../lib/enrollment-sign-in";
test("existing account errors transfer to sign-in without transferring unrelated failures", () => {
  assert.equal(existingAccountError([{code:"form_identifier_exists"}]), true);
  assert.equal(existingAccountError([{code:"identifier_already_signed_up"}]), true);
  for (const errors of [null, [], [null], [{code:"form_password_pwned"}], [{code:"network_error"}]]) assert.equal(existingAccountError(errors),false);
});
test("sign-in transfer preserves enrollment and trade intent with no arbitrary redirect", () => {
  assert.equal(enrollmentSignInUrl(), "/sign-in?checkout=continue");
  assert.equal(enrollmentSignInUrl("trades"), "/sign-in?checkout=continue&next=trades");
  assert.equal(enrollmentSignInUrl("https://other.test"), "/sign-in?checkout=continue");
});

test("Google return restores the first enrollment attempt without accepting expired consent", async () => {
 const {enrollmentAuthResume,enrollmentIdentityUrl}=await import('../lib/enrollment-sign-in');
 const {enrollmentTermsVersion}=await import('../lib/enrollment-consent');
 const now=Date.now(),consent={version:enrollmentTermsVersion,at:now-1000};
 assert.equal(enrollmentIdentityUrl('https://www.slabsupply.co/join?bag=1&ref=FRIEND&next=trades','sign-up'),'/join?bag=1&ref=FRIEND&next=trades&identity=sign-up');
 assert.deepEqual(enrollmentAuthResume('sign-up','',consent,now),{showIdentity:true,accepted:true});
 assert.deepEqual(enrollmentAuthResume(undefined,'#/sso-callback?transfer=1',consent,now),{showIdentity:true,accepted:true});
 assert.deepEqual(enrollmentAuthResume(undefined,'#/sso-callback',null,now),{showIdentity:true,accepted:false});
 assert.deepEqual(enrollmentAuthResume('sign-up','',{...consent,at:now-31*60000},now),{showIdentity:false,accepted:false});
 assert.deepEqual(enrollmentAuthResume(undefined,'',consent,now),{showIdentity:false,accepted:true});
 assert.deepEqual(enrollmentAuthResume(undefined,'#membership',null,now),{showIdentity:false,accepted:false});
 assert.equal(enrollmentIdentityUrl('https://www.slabsupply.co/join?card=pikachu#/sso-callback','sign-in'),'/join?card=pikachu&identity=sign-in#/sso-callback');
});

test('membership authentication skips the arrival-to-join bounce, preserving card resolution and safe intent',async()=>{
 const {enrollmentAuthDestination}=await import('../lib/enrollment-sign-in');
 assert.equal(enrollmentAuthDestination(),'/join?checkout=continue');
 assert.equal(enrollmentAuthDestination('trades'),'/join?checkout=continue&next=trades');
 assert.equal(enrollmentAuthDestination('https://elsewhere.test'),'/join?checkout=continue');
 assert.equal(enrollmentAuthDestination(undefined,'bag'),'/member-entry?checkout=continue&bag=1');
 assert.equal(enrollmentAuthDestination('trades','selection-aerodactyl'),'/member-entry?checkout=continue&next=trades&card=selection-aerodactyl');
});

test('email-code substeps retain enrollment intent without replaying stale or ordinary sign-ins',async()=>{
 const {restoredEnrollmentSignIn,enrollmentAuthDestination}=await import('../lib/enrollment-sign-in');
 const now=Date.now(),saved={enrollment:true,next:'trades',card:undefined,at:now-1000};
 const restored=restoredEnrollmentSignIn(saved,'/sign-in/factor-one',now);
 assert.deepEqual(restored,{enrollment:true,next:'trades',card:undefined});
 assert.equal(enrollmentAuthDestination(restored?.next,restored?.card),'/join?checkout=continue&next=trades');
 assert.equal(restoredEnrollmentSignIn(saved,'/sign-in',now),null);
 assert.equal(restoredEnrollmentSignIn({...saved,at:now-30*60000},'/sign-in/factor-one',now),null);
 assert.equal(restoredEnrollmentSignIn({...saved,at:now+1},'/sign-in/factor-two',now),null);
 assert.equal(restoredEnrollmentSignIn({...saved,enrollment:false},'/sign-in/factor-one',now),null);
 assert.equal(restoredEnrollmentSignIn(null,'/sign-in/factor-one',now),null);
 assert.equal(restoredEnrollmentSignIn({...saved,card:'https://elsewhere.test'},'/sign-in/factor-two',now)?.card,undefined);
 const bag=restoredEnrollmentSignIn({...saved,card:'bag'},'/sign-in/factor-two',now);
 assert.equal(enrollmentAuthDestination(bag?.next,bag?.card),'/member-entry?checkout=continue&next=trades&bag=1');
});
