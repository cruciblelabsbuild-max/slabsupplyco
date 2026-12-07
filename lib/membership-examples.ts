import type {catalogSnapshot} from './inventory-catalog';
import type {inventorySnapshot} from './inventory';
import type {pricingSnapshot} from './card-pricing-store';
import type {discoveryDrop} from './grail-discovery';
import {applyCardPrices} from './card-pricing';
import {inventoryUnitsFor} from './member-selection';
import {nextMonthlyGrailRelease} from './grail-release';
export function membershipExamples(catalog:Awaited<ReturnType<typeof catalogSnapshot>>,stock:Awaited<ReturnType<typeof inventorySnapshot>>,prices:Awaited<ReturnType<typeof pricingSnapshot>>,drop:Awaited<ReturnType<typeof discoveryDrop>>,now=new Date()){
 const products=applyCardPrices(catalog.products,prices),available=(slug:string)=>inventoryUnitsFor(slug,catalog.units).some(unit=>stock.some(s=>s.slug===unit.slug&&s.status==='available'));
 const matched=drop?.cards.find(card=>catalog.units.some(unit=>unit.slug===card.slug||unit.productSlug===card.slug));
 const productSlug=matched?(catalog.units.find(unit=>unit.slug===matched.slug)?.productSlug||matched.slug):null;
 const featured=products.find(card=>card.slug===productSlug)||products.find(card=>card.saleChannel==='grail'&&available(card.slug));
 const release=nextMonthlyGrailRelease(now);
 return {deals:products.filter(card=>card.saleChannel!=='grail'&&available(card.slug)),grail:featured?{card:featured,startsAt:drop?.starts_at||release.startsAt,endsAt:drop?.ends_at||null,stock:matched?.stock||'available'}:null,initialStock:stock,now:now.toISOString()};
}
