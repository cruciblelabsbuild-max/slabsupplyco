import {launchCards,type LaunchCard} from "./launch-inventory";

// Each unit has a unique inventory identity. Duplicate copies share a listing,
// while the sequential starter trio stays one indivisible purchase.
export type InventoryCard=LaunchCard & {productSlug:string};
export const memberSelection:InventoryCard[] = launchCards.flatMap(card => Array.from({length:card.quantity}, (_,index) => ({
  ...card, productSlug:card.slug, slug:index===0?card.slug:`${card.slug}-copy-${index+1}`,
})));
export const inventoryUnitsFor = (slug:string,selection:readonly InventoryCard[]=memberSelection) => {
  const productSlug=selection.find(card=>card.slug===slug)?.productSlug||slug;
  return selection.filter(card=>card.productSlug===productSlug);
};
