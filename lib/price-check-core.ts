import type {CardOfferQuote} from "./card-offer-core";
export type PriceCheckOffer={slug:string;originalCents:number;discountCents:number;finalCents:number;retailCents:number;expiresAt:string};
export type PriceCheckOffers=Record<string,PriceCheckOffer>;
export function approvedPriceCheck(original:number,approved:number,minimum:number){
 if(![original,approved,minimum].every(Number.isSafeInteger)||original<100||approved<1||minimum<0)return 0;
 return Math.floor(Math.max(0,Math.min(approved,Math.floor(original*5/100),original-Math.max(50,minimum)))/100)*100;
}

function reduction(original:number,offer?:PriceCheckOffer){
 return offer&&[offer.originalCents,offer.discountCents,offer.finalCents].every(Number.isSafeInteger)&&offer.originalCents===original&&offer.finalCents===original-offer.discountCents&&offer.finalCents>=50&&offer.discountCents>0&&offer.discountCents<=Math.floor(original*5/100)?offer.discountCents:0;
}

/** Choose one card-discount plan for the bag; never stack a code over a price check. */
export function cardDiscountPlan<T extends {slug:string;productSlug?:string;member:number;retail:number}>(cards:readonly T[],offers:PriceCheckOffers={},promo?:CardOfferQuote|null){
 const subtotal=cards.reduce((s,c)=>s+Math.round(c.member*100),0);
 const checks=cards.map(c=>reduction(Math.round(c.member*100),offers[c.productSlug||c.slug]));
 const checkDiscount=checks.reduce((a,b)=>a+b,0),usePromo=!!promo&&promo.subtotalCents===subtotal&&promo.discountCents>checkDiscount;
 return {subtotalCents:subtotal,discountCents:usePromo?promo!.discountCents:checkDiscount,totalCents:subtotal-(usePromo?promo!.discountCents:checkDiscount),promo:usePromo?promo:undefined,priceChecks:usePromo?{}:offers,checkDiscountCents:checkDiscount};
}
export function priceCheckCards<T extends {slug:string;productSlug?:string;member:number;retail:number}>(cards:readonly T[],offers:PriceCheckOffers){
 return cards.map(c=>{const o=offers[c.productSlug||c.slug],originalMemberCents=Math.round(c.member*100);const discount=reduction(originalMemberCents,o);return {...c,member:(originalMemberCents-discount)/100,originalMemberCents,priceCheckDiscountCents:discount};});
}

export type SeenPriceChecks=Record<string,{session:string;final:number}>;
export function reconcileSeenPriceChecks(previous:SeenPriceChecks,session:string,products:string[],offers:PriceCheckOffers){
 const expired=products.some(slug=>previous[slug]&&(!offers[slug]||previous[slug].session!==session||previous[slug].final!==offers[slug].finalCents));
 const seen={...previous};for(const [slug,o] of Object.entries(offers))seen[slug]={session,final:o.finalCents};
 return {expired,seen};
}
