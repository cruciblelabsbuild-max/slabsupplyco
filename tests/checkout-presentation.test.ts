import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {membershipQuote,referralCouponLabel,checkoutCancelPath,checkoutPaidPath} from '../lib/checkout-presentation';
import {bagCheckoutParams} from '../lib/bag-checkout';
import {referralOfferMetadata} from '../lib/referral-offer';
mock.timers.enable({apis:['Date'],now:Date.parse('2026-11-29T12:00:00Z')});
test('membership checkout separates founding and code savings while preserving the regular rate',()=>{
 assert.equal(membershipQuote().regularCents,14900);assert.equal(membershipQuote().foundingDiscountCents,5000);assert.equal(membershipQuote().membershipCents,9900);assert.equal(membershipQuote().plan,'annual');
 assert.equal(membershipQuote(1000).codeDiscountCents,1000);assert.equal(membershipQuote(1000).membershipCents,8900);
 assert.equal(membershipQuote(9850).membershipCents,50);
 for(const amount of [-1,0.5,9900,Infinity,NaN])assert.throws(()=>membershipQuote(amount));
 assert.equal(referralCouponLabel(5000,1000),'First-year offer $50 + Code $10');
 assert.equal(referralCouponLabel(0,1000),'Code $10');
});
test('membership-only returns to enrollment, card purchases keep the bag, paid membership returns to confirmation',()=>{
 const id='11111111-1111-4111-8111-111111111111';
 assert.equal(checkoutCancelPath(true,0,id),`/join?canceled=${id}`);
 assert.equal(checkoutCancelPath(true,2,id),`/checkout?canceled=${id}`);
 assert.equal(checkoutCancelPath(false,2,id),`/checkout?canceled=${id}`);
 assert.equal(checkoutPaidPath(true,'cs_test_confirmed'),'/membership/welcome?session_id=cs_test_confirmed');
 assert.equal(checkoutPaidPath(false,'cs_test_confirmed'),'/account/orders');
 assert.equal(checkoutPaidPath(true,'https://evil.example'),'/account/orders');
});
test('the Stripe summary names both discount sources and uses the actual first-year charge',()=>{
 const metadata=referralOfferMetadata('prod_membership',1000);
 const params=bagCheckoutParams({slugs:[],membership:true,priceId:'price_annual',origin:'https://www.slabsupply.co',userId:'user_fixture',customerId:'cus_fixture',reservationId:'fixture',expiresAt:1900000000,referralCode:'SLABJONATHAN',membershipOffer:metadata});
 assert.equal(params.cancel_url,'https://www.slabsupply.co/join?canceled=fixture');
 const message=(params.custom_text?.submit as {message:string}).message;
 assert.match(message,/First-year offer: \$50.00 off/);assert.match(message,/SLABJONATHAN: an additional \$10.00 off membership/);assert.match(message,/\$89.00 for the first year, then \$149\/year/);
 assert.doesNotMatch(message,/Cards are one-time purchases/);
});
