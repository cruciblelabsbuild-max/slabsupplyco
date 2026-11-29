import type {StockRecord} from './inventory';
/** A withdrawn copy hides the listing only when no sellable copies remain. */
export function productRemovedFromSale(productSlug:string,selection:readonly {slug:string;productSlug:string}[],stock:readonly StockRecord[]){
 const units=selection.filter(card=>card.productSlug===productSlug);
 const states=new Map(stock.map(item=>[item.slug,item.status]));
 return units.length>0&&units.some(unit=>states.get(unit.slug)==='withdrawn')&&units.every(unit=>['sold','withdrawn'].includes(states.get(unit.slug)||''));
}
