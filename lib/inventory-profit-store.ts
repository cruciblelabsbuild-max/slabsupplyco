import {catalogSnapshot} from './inventory-catalog';
import {readPricingRecords} from './card-pricing-store';
import {inventoryDb} from './inventory-db';
import type {ProfitCard} from './inventory-profit';
export async function inventoryProfitCards():Promise<ProfitCard[]>{
 const [catalog,prices]=await Promise.all([catalogSnapshot(),readPricingRecords()]);
 const stock=await inventoryDb()`SELECT u.product_slug,count(*) FILTER(WHERE i.status IN ('available','reserved'))::int AS quantity FROM ssc_catalog_units u JOIN ssc_inventory i ON i.slug=u.slug GROUP BY u.product_slug`;
 return catalog.products.map(card=>{const price=prices.find(p=>p.slug===card.slug)!;return {slug:card.slug,name:card.name,grade:card.grade,image:card.image,saleChannel:card.saleChannel,retailCents:price.retailCents,discountBps:price.discountBps,fullCostCents:price.fullCostCents??null,quantity:Number(stock.find(s=>s.product_slug===card.slug)?.quantity||0)};});
}
