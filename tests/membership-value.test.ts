import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { membershipValue, membershipValueDefaults, membershipValueFromMonthly } from "../lib/membership-value";
mock.timers.enable({apis:['Date'],now:Date.parse('2026-11-27T12:00:00Z')});

const defaults = membershipValueDefaults;
test("default comparison separates purchase savings, additional credit, member benefits, and membership fee", () => {
  assert.deepEqual(membershipValue(defaults), { retailPurchases: 78000, memberPurchases: 62400, purchaseSavings: 15600, traditionalCredit: 66300, memberCredit: 78000, additionalCredit: 11700, memberBenefits: 9500, totalBenefit: 36800, membershipFee: 9900, netBenefit: 26900 });
});
test("unfavorable credit assumptions and low spending show a negative net benefit", () => {
  const result = membershipValue({ ...defaults, annualSpend: 250, annualTrades: 1000, purchaseDiscount: 0, traditionalTradePercent: 100, memberTradePercent: 80 });
  assert.equal(result.additionalCredit, -20000); assert.equal(result.netBenefit, -20400);
});
test("zero trades, percentage limits, invalid inputs, and fractional dollars remain safe", () => {
  assert.equal(membershipValue({ ...defaults, annualTrades: 0 }).additionalCredit, 0);
  assert.equal(membershipValue({ ...defaults, annualSpend: 100.25, purchaseDiscount: 10 }).purchaseSavings, 1003);
  const result = membershipValue({ annualSpend: NaN, annualTrades: -100, purchaseDiscount: Infinity, traditionalTradePercent: -1, memberTradePercent: 150 });
  assert.equal(result.netBenefit, -400);
});

test("zero inputs retain the annual ticket and shipping benefits and membership fee and upper slider limits remain accurate", () => {
  const empty=membershipValue({...defaults,annualSpend:0,annualTrades:0});
  assert.equal(empty.netBenefit,-400);assert.equal(empty.purchaseSavings,0);assert.equal(empty.additionalCredit,0);
  assert.equal(membershipValue({...defaults,annualSpend:20000,annualTrades:20000}).netBenefit,699600);
});
test("a future configured trade rate can exceed 100 without changing current assumptions", () => {
  const result=membershipValue({...defaults,memberTradePercent:105});
  assert.equal(result.memberCredit,81900);assert.equal(result.additionalCredit,15600);assert.equal(result.netBenefit,30800);
  assert.equal(defaults.memberTradePercent,100);
});

test("monthly inputs annualize both amounts while charging the membership fee once", () => {
  assert.deepEqual(membershipValueFromMonthly(65,65),membershipValue(defaults));
  const changed=membershipValueFromMonthly(130,65);
  assert.equal(changed.retailPurchases,156000);
  assert.equal(changed.purchaseSavings,31200);
  assert.equal(changed.memberCredit,78000);
  assert.equal(changed.additionalCredit,11700);
  assert.equal(changed.membershipFee,9900);
  assert.equal(changed.netBenefit,42500);
  const tradeChange=membershipValueFromMonthly(65,130);
  assert.equal(tradeChange.additionalCredit,23400);
  assert.equal(tradeChange.netBenefit,38600);
  assert.equal(membershipValueFromMonthly(65.25,65).retailPurchases,78300);
});
