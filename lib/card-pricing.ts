import {launchCards,type LaunchCard} from "./launch-inventory";
export type CardPrice={retail:number;member:number;estimateSupported?:boolean};
export type CardPrices=Record<string,CardPrice>;
export type PricingRecord={slug:string;retailCents:number;discountBps:number;revision:number;updatedAt:string|null;fullCostCents?:number|null};
export class PricingError extends Error {}
export function calculateCardPrice(retailCents:number,discountBps:number):CardPrice {
 if(!Number.isSafeInteger(retailCents)||retailCents<100||retailCents>100_000_000||retailCents%100!==0)throw new PricingError("Enter a whole-dollar retail price between $1 and $1,000,000.");
 if(!Number.isSafeInteger(discountBps)||discountBps<0||discountBps>9900)throw new PricingError("Enter a discount from 0% to 99%, with at most two decimal places.");
 const member=Math.floor(retailCents*(10000-discountBps)/1_000_000);
 if(member<1)throw new PricingError("The member price must be at least $1. Reduce the discount or increase retail.");
 return {retail:retailCents/100,member};
}
/** Full acquisition cost per copy; a blank value stays unknown. */
export function fullCostInput(value:unknown):number|null{
 const text=String(value??'').trim();if(!text)return null;
 if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(text)||Number(text)>1000000)throw new PricingError("Full cost must be between $0 and $1,000,000, with at most two decimal places.");
 return Math.round(Number(text)*100);
}
export function pricingInput(body:Record<string,unknown>,products:readonly LaunchCard[]=launchCards){
 const slug=typeof body.slug==="string"?body.slug:"";
 if(!products.some(card=>card.slug===slug))throw new PricingError("Choose a card from the member selection.");
 const retail=String(body.retail??""),discount=String(body.discount??"");
 if(!/^\d{1,7}$/.test(retail))throw new PricingError("Retail must be a whole-dollar amount.");
 if(!/^\d{1,2}(?:\.\d{1,2})?$/.test(discount))throw new PricingError("Discount must be between 0% and 99%, with at most two decimals.");
 const retailCents=Number(retail)*100,discountBps=Math.round(Number(discount)*100);
 calculateCardPrice(retailCents,discountBps);
 if(!Number.isSafeInteger(body.revision)||Number(body.revision)<0)throw new PricingError("Refresh the editor before saving.");
 return {slug,retailCents,discountBps,revision:Number(body.revision),...(Object.hasOwn(body,"fullCost")?{fullCostCents:fullCostInput(body.fullCost)}:{})};
}
export const defaultPricingRecords=(products:readonly LaunchCard[]=launchCards):PricingRecord[]=>products.map(card=>({slug:card.slug,retailCents:Math.floor(card.retail)*100,discountBps:800,revision:0,updatedAt:null}));
export const pricesFromRecords=(records:PricingRecord[]):CardPrices=>Object.fromEntries(records.map(row=>[row.slug,calculateCardPrice(row.retailCents,row.discountBps)]));
export const defaultCardPrices=()=>pricesFromRecords(defaultPricingRecords());
export function applyCardPrices<T extends {slug:string;productSlug?:string;retail:number;member:number}>(cards:readonly T[],prices:CardPrices):T[]{
 return cards.map(card=>({...card,...prices[card.productSlug||card.slug]}));
}
