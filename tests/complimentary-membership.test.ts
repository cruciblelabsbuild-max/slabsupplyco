import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifiedGoogleEmail,complimentaryPeriod} from '../lib/complimentary-membership';
const user={primaryEmailAddressId:'email_1',emailAddresses:[{id:'email_1',emailAddress:'Jonathan@example.com',verification:{status:'verified'}}],externalAccounts:[{provider:'oauth_google',emailAddress:'jonathan@example.com'}]};
test('complimentary access requires matching verified primary Google email',()=>{
 assert.equal(verifiedGoogleEmail(user),'jonathan@example.com');
 assert.equal(verifiedGoogleEmail({...user,externalAccounts:[]}),null);
 assert.equal(verifiedGoogleEmail({...user,externalAccounts:[{provider:'oauth_google',emailAddress:'other@example.com'}]}),null);
 assert.equal(verifiedGoogleEmail({...user,emailAddresses:[{...user.emailAddresses[0],verification:{status:'unverified'}}]}),null);
});
test('permanent access maintains annual benefit periods without a billing renewal',()=>{
 const first=complimentaryPeriod('user_abc','2026-11-29T12:00:00Z',new Date('2026-11-30'));
 const next=complimentaryPeriod('user_abc','2026-11-29T12:00:00Z',new Date('2027-11-30'));
 assert.equal(first.state,'active-test');assert.equal(first.renewsAt,null);assert.equal(first.activeUntil,null);
 assert.equal(first.periodEnd,next.periodStart);assert.equal(next.subscriptionId,'complimentary:user_abc');
 assert.throws(()=>complimentaryPeriod('user_abc','invalid'));
});
