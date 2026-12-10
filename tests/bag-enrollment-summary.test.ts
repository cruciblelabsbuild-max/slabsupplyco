import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import EnrollmentPriceSummary from '../components/club/EnrollmentPriceSummary';
import {membershipQuote} from '../lib/checkout-presentation';
import {hasRecentEnrollmentConsent,enrollmentTermsVersion} from '../lib/enrollment-consent';
mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-02T12:00:00Z')});
test('bag summary separates cards from annual membership and counts each charge once',()=>{
 const html=renderToStaticMarkup(createElement(EnrollmentPriceSummary,{compact:true,quote:membershipQuote(),cardCents:4200}));
 assert.match(html,/Cards<\/dt><dd>\$42<\/dd>/);assert.match(html,/Annual membership · first year<\/dt><dd>\$99/);assert.match(html,/Today’s total<\/dt><dd>\$141/);assert.equal((html.match(/>Cards</g)||[]).length,1);assert.doesNotMatch(html,/<strong/);
 const discounted=renderToStaticMarkup(createElement(EnrollmentPriceSummary,{compact:true,quote:membershipQuote(1000),code:'FRIEND',cardCents:4200}));
 assert.match(discounted,/First-year offer/);assert.match(discounted,/Promotion · FRIEND/);assert.match(discounted,/Today’s total<\/dt><dd>\$131/);assert.equal((discounted.match(/>Cards</g)||[]).length,1);
});
test('automatic checkout continuation still requires current explicit membership consent',()=>{
 const now=Date.now();assert.equal(hasRecentEnrollmentConsent({version:enrollmentTermsVersion,at:now}),true);
 for(const consent of [null,{}, {accepted:true},{version:'old',at:now},{version:enrollmentTermsVersion,at:now-31*60000},{version:enrollmentTermsVersion,at:now+1000}])assert.equal(hasRecentEnrollmentConsent(consent),false);
});

test('combined membership and card promotions keep their separate removal controls and reconcile once',()=>{
 const html=renderToStaticMarkup(createElement(EnrollmentPriceSummary,{compact:true,quote:membershipQuote(1000),code:'SLAB10',cardCents:14300,cardDiscount:{code:'FIRSTCARD',discountCents:1430},onRemoveMembershipPromotion:()=>{},onRemovePromotion:()=>{}}));
 assert.match(html,/Promotion · SLAB10/);assert.match(html,/Promotion · FIRSTCARD/);
 assert.match(html,/aria-label="Remove promotion SLAB10"/);assert.match(html,/aria-label="Remove promotion FIRSTCARD"/);
 assert.match(html,/Today’s total<\/dt><dd>\$217.70/);assert.equal((html.match(/>Cards</g)||[]).length,1);
});
