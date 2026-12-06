import {test} from 'node:test';
import assert from 'node:assert/strict';
import {membershipOfferBannerText} from '../lib/membership-offer-copy';
import {membershipPromotion} from '../lib/membership-plan';
test('offer banner has one first-year price and ends exactly with the promotion',()=>{
 assert.equal(membershipOfferBannerText(membershipPromotion.endsAt-1),'Get your first year for $99 when you join by Dec. 31.');
 assert.equal(membershipOfferBannerText(membershipPromotion.endsAt),null);
 assert.equal(membershipOfferBannerText(membershipPromotion.endsAt+1),null);
});
