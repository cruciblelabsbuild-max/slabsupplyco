import type {MembershipQuote} from '../../lib/checkout-presentation';
const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100?2:0}).format(cents/100);
export default function EnrollmentPriceSummary({quote,code,cardCents=0,compact=false,cardDiscount,onRemovePromotion,onRemoveMembershipPromotion}:{quote:MembershipQuote;code?:string;cardCents?:number;compact?:boolean;cardDiscount?:{code:string;discountCents:number};onRemovePromotion?:()=>void;onRemoveMembershipPromotion?:()=>void}){
 const monthly=quote.plan==='monthly',introductory=quote.membershipCents<quote.regularCents,label=monthly?'Monthly membership':'Annual membership',firstPeriod=monthly?'first month':'first year';
 return <dl className="enrollment-price-summary" aria-label="Checkout total">
  {compact&&cardCents>0&&<div><dt>Cards</dt><dd>{money(cardCents)}</dd></div>}
  <div><dt>{compact?(introductory?`${label} · ${firstPeriod}`:label):code?label:'Membership'}</dt><dd>{money(code?quote.regularCents:quote.membershipCents)}{!compact&&!code&&introductory?` ${firstPeriod}`:''}</dd></div>
  {code&&quote.foundingDiscountCents>0&&<div className="enrollment-discount"><dt>First-year offer</dt><dd>−{money(quote.foundingDiscountCents)}</dd></div>}
  {code&&<div className="enrollment-discount"><dt className="checkout-promotion-label"><span>Promotion · {code}</span>{onRemoveMembershipPromotion&&<button type="button" className="checkout-promotion-remove" aria-label={`Remove promotion ${code}`} onClick={onRemoveMembershipPromotion}>Remove</button>}</dt><dd>{quote.codeDiscountCents?`−${money(quote.codeDiscountCents)}`:'Applied'}</dd></div>}
  {!compact&&cardCents>0&&<div><dt>Cards</dt><dd>{money(cardCents)}</dd></div>}
  {cardDiscount&&<div className="enrollment-discount"><dt className="checkout-promotion-label"><span>Promotion · {cardDiscount.code}</span>{onRemovePromotion&&<button type="button" className="checkout-promotion-remove" aria-label={`Remove promotion ${cardDiscount.code}`} onClick={onRemovePromotion}>Remove</button>}</dt><dd>−{money(cardDiscount.discountCents)}</dd></div>}
  {(code||cardCents>0)&&<div className="enrollment-total"><dt>Today’s total</dt><dd>{money(quote.membershipCents+cardCents-(cardDiscount?.discountCents||0))}</dd></div>}
 </dl>;
}
