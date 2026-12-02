import test from 'node:test';
import assert from 'node:assert/strict';
import {supportedMarketEstimate,marketComparison} from '../lib/market-comparison';
import {calculateCardPrice,pricesFromRecords} from '../lib/card-pricing';
import {bagCheckoutParams} from '../lib/bag-checkout';
import {inventoryUnitsFor} from '../lib/member-selection';
const card={grade:'CGC Pristine 10',reference:{url:'https://www.pricecharting.com/game/pokemon/verified-card',source:'Recorded completed sale',soldAt:'2026-11-12',checkedAt:'2026-12-01',value:100,grade:'CGC Pristine 10',basis:'Matched card, edition, language and CGC Pristine grade.'}};
test('comparison needs a saved matching-grade sale at the displayed estimate',()=>{
 assert.equal(supportedMarketEstimate(card,100),true);
 for(const candidate of [{...card,reference:undefined},{...card,grade:'CGC Gem Mint 10'},{...card,reference:{...card.reference,basis:'Unverified asking price only'}},{...card,reference:{...card.reference,soldAt:'2026-12-03'}},{...card,reference:{...card.reference,soldAt:'2026-02-30'}}])assert.equal(supportedMarketEstimate(candidate,100),false);
 assert.equal(supportedMarketEstimate(card,120),false);
 assert.equal(supportedMarketEstimate({...card,reference:{...card.reference,value:100.99}},100),true);
});
test('savings and whole percent come from displayed prices; unsupported or nonpositive savings are omitted',()=>{
 assert.deepEqual(marketComparison(100,80,true),{estimate:100,member:80,savings:20,percent:20});
 assert.deepEqual(marketComparison(149,99,true),{estimate:149,member:99,savings:50,percent:33});
 const actual=calculateCardPrice(1800,800);assert.equal(actual.member,16);
 assert.deepEqual(marketComparison(actual.retail,actual.member,true),{estimate:18,member:16,savings:2,percent:11});
 for(const [estimate,member,supported] of [[100,100,true],[100,101,true],[100,80,false],[0,1,true],[NaN,80,true]] as const)assert.equal(marketComparison(estimate,member,supported),null);
});
test('display comparisons do not change the saved price paid at Stripe checkout',()=>{
 const unit=inventoryUnitsFor('launch-tangela')[0];
 const prices=pricesFromRecords([{slug:unit.productSlug,retailCents:10000,discountBps:2000,revision:1,updatedAt:null}]);
 const display=marketComparison(prices[unit.productSlug].retail,prices[unit.productSlug].member,true)!;
 const checkout=bagCheckoutParams({slugs:[unit.slug],prices,membership:false,priceId:'unused',origin:'https://www.slabsupply.co',userId:'user_qa',customerId:'cus_qa',reservationId:'qa',expiresAt:2000000000});
 assert.equal(checkout.line_items![0].price_data!.unit_amount,display.member*100);
});
