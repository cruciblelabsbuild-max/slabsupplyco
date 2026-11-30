import { annualMembership } from "./membership-plan";
export type ValueAssumptions = {
  annualSpend: number;
  annualTrades: number;
  purchaseDiscount: number;
  traditionalTradePercent: number;
  memberTradePercent: number;
};

export const membershipValueDefaults: ValueAssumptions = {
  annualSpend: 65 * 12,
  annualTrades: 65 * 12,
  purchaseDiscount: 20,
  traditionalTradePercent: 85,
  memberTradePercent: 100,
};

/** Dollar inputs become cents before comparison; adverse scenarios remain visible. */
export function membershipValue(input: ValueAssumptions) {
  const cents = (value: number) => Math.round(Math.max(0, Number.isFinite(value) ? value : 0) * 100);
  const percent = (value: number, maximum = 100) => Math.min(maximum, Math.max(0, Number.isFinite(value) ? value : 0));
  const retailPurchases = cents(input.annualSpend);
  const trades = cents(input.annualTrades);
  const purchaseSavings = Math.round(retailPurchases * percent(input.purchaseDiscount) / 100);
  const traditionalCredit = Math.round(trades * percent(input.traditionalTradePercent) / 100);
  const memberCredit = Math.round(trades * percent(input.memberTradePercent, Number.POSITIVE_INFINITY) / 100);
  const additionalCredit = memberCredit - traditionalCredit;
  const memberBenefits = 9500; // Annual Collect-A-Con ticket and free-shipping benefit, in cents.
  const totalBenefit = purchaseSavings + additionalCredit + memberBenefits;
  const membershipFee = annualMembership.amountCents;
  return { retailPurchases, memberPurchases: retailPurchases - purchaseSavings, purchaseSavings, traditionalCredit, memberCredit, additionalCredit, memberBenefits, totalBenefit, membershipFee, netBenefit: totalBenefit - membershipFee };
}

/** Monthly dollar inputs feed the same annual comparison, with one annual fee. */
export function membershipValueFromMonthly(monthlySpend:number,monthlyTrades:number) {
  return membershipValue({...membershipValueDefaults,annualSpend:monthlySpend*12,annualTrades:monthlyTrades*12});
}
