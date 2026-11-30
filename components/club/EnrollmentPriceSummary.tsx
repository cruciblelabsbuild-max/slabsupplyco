import {annualMembership} from '../../lib/membership-plan';
import type {MembershipQuote} from '../../lib/checkout-presentation';
const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100?2:0}).format(cents/100);
export default function EnrollmentPriceSummary({quote,code,cardCents=0}:{quote:MembershipQuote;code?:string;cardCents?:number}){
 return <dl className="enrollment-price-summary" aria-label="Checkout total">
  <div><dt>{code?'Annual membership':'Membership'}</dt><dd>{money(code?quote.regularCents:quote.membershipCents)}{!code&&annualMembership.amount<annualMembership.regularAmount?' first year':''}</dd></div>
  {code&&quote.foundingDiscountCents>0&&<div className="enrollment-discount"><dt>First-year offer</dt><dd>−{money(quote.foundingDiscountCents)}</dd></div>}
  {code&&<div className="enrollment-discount"><dt>Code · {code}</dt><dd>{quote.codeDiscountCents?`−${money(quote.codeDiscountCents)}`:'Applied'}</dd></div>}
  {cardCents>0&&<div><dt>Cards</dt><dd>{money(cardCents)}</dd></div>}
  {(code||cardCents>0)&&<div className="enrollment-total"><dt>Today’s total</dt><dd>{money(quote.membershipCents+cardCents)}</dd></div>}
 </dl>;
}
