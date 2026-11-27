import {test} from "node:test";
import assert from "node:assert/strict";
import {calculateCardPrice,pricingInput,defaultCardPrices,defaultPricingRecords,pricesFromRecords,applyCardPrices} from "../lib/card-pricing";
import {inventoryUnitsFor} from "../lib/member-selection";
import {bagTotals} from "../lib/bag";
import {bagCheckoutParams} from "../lib/bag-checkout";
import {createCardCheckout} from "../lib/card-checkout";
import type Stripe from "stripe";

test("retail is whole dollars; custom discounts round the member price down and protect positive prices",()=>{
 assert.deepEqual(calculateCardPrice(10100,850),{retail:101,member:92});
 assert.deepEqual(calculateCardPrice(10000,0),{retail:100,member:100});
 assert.deepEqual(calculateCardPrice(10000,9900),{retail:100,member:1});
 for(const [retail,discount] of [[10001,800],[0,800],[100,-1],[100,800],[10000,10000],[1e12,800],[Infinity,1],[10000,1.2]])assert.throws(()=>calculateCardPrice(retail,discount));
 const defaults=defaultCardPrices();for(const record of defaultPricingRecords()){
  assert.equal(defaults[record.slug].retail,record.retailCents/100);
  assert.ok(Number.isInteger(defaults[record.slug].retail));assert.ok(Number.isInteger(defaults[record.slug].member));
 }
});
test("admin input rejects unknown cards, forged revisions, fractional retail, and malformed percentages",()=>{
 const valid={slug:"launch-tangela",retail:"200",discount:"12.25",revision:0};
 assert.deepEqual(pricingInput(valid),{slug:valid.slug,retailCents:20000,discountBps:1225,revision:0});
 for(const change of [{slug:"launch-tangela-copy-2"},{slug:"unknown"},{retail:"20.10"},{retail:"1e3"},{retail:"NaN"},{discount:"100"},{discount:"-1"},{discount:"8.123"},{discount:""},{revision:-1},{revision:"1"},{revision:1.5}])assert.throws(()=>pricingInput({...valid,...change}));
});
test("saved prices propagate to all copies, bag totals, and exact Stripe line items without changing inventory identities",async()=>{
 const originals=inventoryUnitsFor("launch-tangela");const prices=pricesFromRecords(defaultPricingRecords().map(row=>row.slug==="launch-tangela"?{...row,retailCents:20000,discountBps:1225}:row));
 const cards=applyCardPrices(originals,prices);assert.equal(cards.length,2);
 assert.deepEqual(cards.map(c=>c.member),[175,175]);assert.deepEqual(cards.map(c=>c.slug),originals.map(c=>c.slug));
 assert.notEqual(originals[0].retail,200);
 const slugs=cards.map(c=>c.slug),totals=bagTotals(slugs,prices);assert.equal(totals.memberCents,35000);assert.equal(totals.retailCents,40000);
 const params=bagCheckoutParams({slugs,prices,membership:false,priceId:"unused",origin:"https://www.slabsupply.co",userId:"user_qa",customerId:"cus_qa",reservationId:"qa",expiresAt:2000000000});
 assert.deepEqual(params.line_items!.map(item=>item.price_data!.unit_amount),[17500,17500]);
 assert.equal(params.metadata!.card_cents,"35000");assert.equal(params.metadata!.retail_cents,"40000");
 let legacy:Stripe.Checkout.SessionCreateParams|undefined;
 const stripe={checkout:{sessions:{create:async(p:Stripe.Checkout.SessionCreateParams)=>{legacy=p;return {url:"https://checkout.stripe.com/c/pay/qa",livemode:false};}}}} as unknown as Stripe;
 await createCardCheckout(stripe,{slug:slugs[0],membership:false,priceId:"unused",origin:"https://www.slabsupply.co",userId:"user_qa",customerId:"cus_qa",key:"qa"},prices);
 assert.equal(legacy!.line_items![0].price_data!.unit_amount,17500);
});
