import {annualMembership} from './membership-plan';
export function membershipQuote(extraDiscountCents=0){
 if(!Number.isSafeInteger(extraDiscountCents)||extraDiscountCents<0||extraDiscountCents>annualMembership.amountCents-50)throw Error('This code is not available.');
 return {regularCents:annualMembership.regularAmountCents,foundingDiscountCents:annualMembership.regularAmountCents-annualMembership.amountCents,codeDiscountCents:extraDiscountCents,membershipCents:annualMembership.amountCents-extraDiscountCents};
}
export type MembershipQuote=ReturnType<typeof membershipQuote>;
const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100?2:0}).format(cents/100);
export function referralCouponLabel(base:number,extra:number){return `${base?`First-year offer ${money(base)} + `:''}Code ${money(extra)}`;}
export function checkoutCancelPath(membership:boolean,cardCount:number,reservationId:string){return `${membership&&cardCount===0?'/join':'/checkout'}?canceled=${encodeURIComponent(reservationId)}`;}
export function checkoutPaidPath(membership:boolean,sessionId?:string|null){return membership&&sessionId&&/^cs_(?:test|live)_[A-Za-z0-9_]+$/.test(sessionId)?`/membership/welcome?session_id=${encodeURIComponent(sessionId)}`:'/account/orders';}
