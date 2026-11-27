import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { membershipValue, membershipValueDefaults } from "../lib/membership-value";
mock.timers.enable({apis:['Date'],now:Date.parse('2026-11-27T12:00:00Z')});

const defaults = membershipValueDefaults;
test("default comparison separates purchase savings, additional credit, member benefits, and membership fee", () => {
  assert.deepEqual(membershipValue(defaults), { retailPurchases: 170000, memberPurchases: 144500, purchaseSavings: 25500, traditionalCredit: 170000, memberCredit: 200000, additionalCredit: 30000, memberBenefits: 4000, totalBenefit: 59500, membershipFee: 9900, netBenefit: 49600 });
});
test("unfavorable credit assumptions and low spending show a negative net benefit", () => {
  const result = membershipValue({ ...defaults, annualSpend: 250, annualTrades: 1000, purchaseDiscount: 0, traditionalTradePercent: 100, memberTradePercent: 80 });
  assert.equal(result.additionalCredit, -20000); assert.equal(result.netBenefit, -25900);
});
test("zero trades, percentage limits, invalid inputs, and fractional dollars remain safe", () => {
  assert.equal(membershipValue({ ...defaults, annualTrades: 0 }).additionalCredit, 0);
  assert.equal(membershipValue({ ...defaults, annualSpend: 100.25, purchaseDiscount: 10 }).purchaseSavings, 1003);
  const result = membershipValue({ annualSpend: NaN, annualTrades: -100, purchaseDiscount: Infinity, traditionalTradePercent: -1, memberTradePercent: 150 });
  assert.equal(result.netBenefit, -5900);
});

test("zero inputs retain the annual ticket benefit and membership fee and upper slider limits remain accurate", () => {
  const empty=membershipValue({...defaults,annualSpend:0,annualTrades:0});
  assert.equal(empty.netBenefit,-5900);assert.equal(empty.purchaseSavings,0);assert.equal(empty.additionalCredit,0);
  assert.equal(membershipValue({...defaults,annualSpend:20000,annualTrades:20000}).netBenefit,594100);
});
test("a future configured trade rate can exceed 100 without changing current assumptions", () => {
  const result=membershipValue({...defaults,memberTradePercent:105});
  assert.equal(result.memberCredit,210000);assert.equal(result.additionalCredit,40000);assert.equal(result.netBenefit,59600);
  assert.equal(defaults.memberTradePercent,100);
});
