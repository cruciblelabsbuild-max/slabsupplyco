import {launchCards} from "./launch-inventory";

// Each unit has a unique inventory identity. Duplicate copies share a listing,
// while the sequential starter trio stays one indivisible purchase.
export const memberSelection = launchCards.flatMap(card => Array.from({length:card.quantity}, (_,index) => ({
  ...card, productSlug:card.slug, slug:index===0?card.slug:`${card.slug}-copy-${index+1}`,
})));
export const inventoryUnitsFor = (slug:string) => {
  const productSlug=memberSelection.find(card=>card.slug===slug)?.productSlug||slug;
  return memberSelection.filter(card=>card.productSlug===productSlug);
};
