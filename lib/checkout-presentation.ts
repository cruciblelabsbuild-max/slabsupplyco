import {membershipPlanQuote,type MembershipPlan} from './membership-plan';
export function membershipQuote(extraDiscountCents=0,now=Date.now(),plan:MembershipPlan='annual'){
 const quote=membershipPlanQuote(plan,now);
 if(!Number.isSafeInteger(extraDiscountCents)||extraDiscountCents<0||extraDiscountCents>quote.membershipCents-50||plan==='monthly'&&extraDiscountCents!==0)throw Error(plan==='monthly'?'This code applies to Annual membership.':'This code is not available.');
 return {...quote,codeDiscountCents:extraDiscountCents,membershipCents:quote.membershipCents-extraDiscountCents};
}
export type MembershipQuote=ReturnType<typeof membershipQuote>;
const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100?2:0}).format(cents/100);
export function referralCouponLabel(base:number,extra:number){return `${base?`First-year offer ${money(base)} + `:''}Code ${money(extra)}`;}
export function checkoutCancelPath(membership:boolean,cardCount:number,reservationId:string,plan?:MembershipPlan){return `${membership&&cardCount===0?'/join':'/checkout'}?canceled=${encodeURIComponent(reservationId)}${membership&&plan?`&plan=${plan}`:''}`;}
export function checkoutPaidPath(membership:boolean,sessionId?:string|null){return membership&&sessionId&&/^cs_(?:test|live)_[A-Za-z0-9_]+$/.test(sessionId)?`/membership/welcome?session_id=${encodeURIComponent(sessionId)}`:'/account/orders';}
