import type {PriceCheckOffer} from './price-check-core';
/** Bind a revealed offer to this product and its current published price. */
export function appliedPriceCheck(slug:string,offer:PriceCheckOffer|undefined,price:{member:number;retail:number}|undefined):offer is PriceCheckOffer{
 return !!offer&&!!price&&offer.slug===slug&&[offer.originalCents,offer.finalCents,offer.discountCents,offer.retailCents].every(Number.isSafeInteger)&&offer.originalCents===Math.round(price.member*100)&&offer.retailCents===Math.round(price.retail*100)&&offer.discountCents>0&&offer.discountCents<=Math.floor(offer.originalCents*.05)&&offer.finalCents>=50&&offer.finalCents===offer.originalCents-offer.discountCents;
}
