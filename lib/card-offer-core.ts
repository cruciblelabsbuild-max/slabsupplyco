export type CardOffer={code:string;label:string;percentBps:number;capCents:number;expiresAt:string|null;maxUses:number|null;perMemberLimit:number;firstOrderOnly:boolean;active:boolean;revision:number};
export type CardOfferQuote={kind:'cards';code:string;discountCents:number;subtotalCents:number;totalCents:number;percentBps:number;capCents:number;revision:number;firstOrderOnly:boolean};
export class CardOfferError extends Error{}
export const cardOfferCodePattern=/^[A-Z0-9][A-Z0-9-]{2,31}$/;
export function cardOfferDiscount(subtotal:number,offer:Pick<CardOffer,'percentBps'|'capCents'>){
 if(!Number.isSafeInteger(subtotal)||subtotal<1||!Number.isSafeInteger(offer.percentBps)||offer.percentBps<1||offer.percentBps>9900||!Number.isSafeInteger(offer.capCents)||offer.capCents<1)throw new CardOfferError('Check the card offer amounts.');
 return Math.min(offer.capCents,Math.floor(subtotal*offer.percentBps/10000));
}
export function allocateCardOffer<T extends {member:number}>(cards:readonly T[],discount:number){
 const cents=cards.map(card=>Math.round(card.member*100)),total=cents.reduce((a,b)=>a+b,0);
 if(!Number.isSafeInteger(discount)||discount<0||discount>=total)throw new CardOfferError('This card discount is not available.');
 const shares=cents.map(gross=>Number(BigInt(discount)*BigInt(gross)/BigInt(total)));let remainder=discount-shares.reduce((a,b)=>a+b,0);
 for(let i=0;remainder;i=(i+1)%shares.length){if(shares[i]<cents[i]){shares[i]++;remainder--;}}
 return cards.map((card,i)=>({...card,member:(cents[i]-shares[i])/100,cardDiscountCents:shares[i]}));
}
export function cardOfferInput(raw:Record<string,unknown>){
 const code=String(raw.code||'').trim().toUpperCase(),label=String(raw.label||'').trim();
 const percent=String(raw.percent??''),cap=String(raw.cap??'');
 if(!cardOfferCodePattern.test(code)||code.startsWith('SLAB-')||code==='SLAB10')throw new CardOfferError('Use 3–32 letters, numbers or hyphens. SLAB- and SLAB10 are reserved for Slab Supply.');
 if(label.length>100||!/^\d{1,2}(\.\d{1,2})?$/.test(percent)||Number(percent)<=0||Number(percent)>99||!/^\d{1,7}(\.\d{1,2})?$/.test(cap)||Number(cap)<=0||Number(cap)>1000000)throw new CardOfferError('Enter a percentage above 0 and up to 99, and a positive dollar cap up to $1,000,000.');
 const limit=(v:unknown,optional=false)=>{if(optional&&(v===''||v===null||v===undefined))return null;const n=Number(v);if(!Number.isSafeInteger(n)||n<1||n>1000000)throw new CardOfferError('Usage limits must be whole numbers from 1 to 1,000,000.');return n;};
 const expiresAt=raw.expiresAt?String(raw.expiresAt):null;
 if(expiresAt&&(!Number.isFinite(Date.parse(expiresAt))||!/^\d{4}-\d{2}-\d{2}T/.test(expiresAt)))throw new CardOfferError('Choose a valid expiration date and time.');
 if(typeof raw.firstOrderOnly!=='boolean'||typeof raw.active!=='boolean')throw new CardOfferError('Choose the offer eligibility and status.');
 return {code,label,percentBps:Math.round(Number(percent)*100),capCents:Math.round(Number(cap)*100),expiresAt:expiresAt?new Date(expiresAt).toISOString():null,maxUses:limit(raw.maxUses,true),perMemberLimit:limit(raw.perMemberLimit)!,firstOrderOnly:raw.firstOrderOnly,active:raw.active};
}
