import {applyCardPrices,defaultCardPrices,type CardPrices} from "./card-pricing";
import {memberSelection,type InventoryCard} from "./member-selection";
export const maxBagCards=20;
export const bagCards=memberSelection.map(({slug,productSlug,name,grade,image,retail,member,physicalCount})=>({slug,productSlug,name,grade,image,retail,member,physicalCount}));
export function normalizeBag(value:unknown,selection:readonly InventoryCard[]=memberSelection):string[]{
 if(!Array.isArray(value))return [];
 return [...new Set(value.filter((slug):slug is string=>typeof slug==="string"&&selection.some(card=>card.slug===slug)))].slice(0,maxBagCards);
}
export function checkoutSlugs(value:unknown,selection:readonly InventoryCard[]=memberSelection):string[]{
 if(!Array.isArray(value)||!value.length||value.length>maxBagCards||value.some(slug=>typeof slug!=="string")||new Set(value).size!==value.length)throw new Error("Please check the cards in your bag.");
 const normalized=normalizeBag(value,selection).sort();
 if(normalized.length!==value.length)throw new Error("One of these cards is unavailable.");
 return normalized;
}
export function bagTotals(slugs:readonly string[],prices:CardPrices=defaultCardPrices(),selection:readonly InventoryCard[]=memberSelection){
 const cards=applyCardPrices(selection.filter(card=>slugs.includes(card.slug)),prices);
 const retailCents=cards.reduce((sum,card)=>sum+Math.round(card.retail*100),0);
 const memberCents=cards.reduce((sum,card)=>sum+Math.round(card.member*100),0);
 return {cards,retailCents,memberCents,savingsCents:retailCents-memberCents,physicalCount:cards.reduce((sum,card)=>sum+card.physicalCount,0)};
}
