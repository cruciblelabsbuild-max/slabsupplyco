import {test} from 'node:test';
import assert from 'node:assert/strict';
import {appliedPriceCheck} from '../lib/price-confirmation-core';
import type {PriceCheckOffer} from '../lib/price-check-core';

const price={member:143,retail:156};
const offer:PriceCheckOffer={slug:'member-card',originalCents:14300,discountCents:700,finalCents:13600,retailCents:15600,expiresAt:'2099-01-01T00:00:00Z'};

test('only a lower offer tied to this product and current catalog amounts is applied',()=>{
 assert.equal(appliedPriceCheck('member-card',offer,price),true);
 assert.equal(appliedPriceCheck('different-card',offer,price),false);
 assert.equal(appliedPriceCheck('member-card',undefined,price),false);
 assert.equal(appliedPriceCheck('member-card',offer,undefined),false);
 assert.equal(appliedPriceCheck('member-card',offer,{...price,member:144}),false);
 assert.equal(appliedPriceCheck('member-card',offer,{...price,retail:157}),false);
 assert.equal(appliedPriceCheck('member-card',{...offer,originalCents:14200},price),false);
 assert.equal(appliedPriceCheck('member-card',{...offer,retailCents:15700},price),false);
});

test('cent-based applied amounts are preserved and must reconcile exactly',()=>{
 const cents:PriceCheckOffer={...offer,originalCents:1100,discountCents:50,finalCents:1050,retailCents:1200};
 assert.equal(appliedPriceCheck('member-card',cents,{member:11,retail:12}),true);
 const decimalCatalog:PriceCheckOffer={...offer,originalCents:10010,discountCents:10,finalCents:10000,retailCents:11025};
 assert.equal(appliedPriceCheck('member-card',decimalCatalog,{member:100.10,retail:110.25}),true);
 assert.equal(appliedPriceCheck('member-card',{...cents,finalCents:1049},{member:11,retail:12}),false);
 assert.equal(appliedPriceCheck('member-card',{...cents,discountCents:50.5},{member:11,retail:12}),false);
 assert.equal(appliedPriceCheck('member-card',{...cents,finalCents:NaN},{member:11,retail:12}),false);
 assert.equal(appliedPriceCheck('member-card',{...cents,retailCents:Infinity},{member:11,retail:12}),false);
});

test('zero discounts, offers beyond the approved cap and prices below the safety floor are rejected',()=>{
 assert.equal(appliedPriceCheck('member-card',{...offer,discountCents:0,finalCents:14300},price),false);
 assert.equal(appliedPriceCheck('member-card',{...offer,discountCents:-100,finalCents:14400},price),false);
 assert.equal(appliedPriceCheck('member-card',{...offer,discountCents:716,finalCents:13584},price),false);
 const boundary={...offer,originalCents:1000,retailCents:1200,discountCents:50,finalCents:950};
 assert.equal(appliedPriceCheck('member-card',boundary,{member:10,retail:12}),true);
 assert.equal(appliedPriceCheck('member-card',{...boundary,originalCents:51,discountCents:2,finalCents:49},{member:.51,retail:12}),false);
});
