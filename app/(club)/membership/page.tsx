import MembershipShowcase from '../../../components/MembershipShowcase';
import {catalogSnapshot} from '../../../lib/inventory-catalog';
import {inventorySnapshot} from '../../../lib/inventory';
import {pricingSnapshot} from '../../../lib/card-pricing-store';
import {applyCardPrices} from '../../../lib/card-pricing';
import {inventoryUnitsFor} from '../../../lib/member-selection';
import {discoveryDrop} from '../../../lib/grail-discovery';
import {nextMonthlyGrailRelease} from '../../../lib/grail-release';
import {annualMembership,membershipPromotionActive} from '../../../lib/membership-plan';
export const metadata={title:'Membership · Slab Supply Co.'};
export default async function MembershipPage(){
 const [catalog,stock,prices]=await Promise.all([catalogSnapshot(),inventorySnapshot(),pricingSnapshot()]);
 const products=applyCardPrices(catalog.products,prices),available=(slug:string)=>inventoryUnitsFor(slug,catalog.units).some(unit=>stock.some(s=>s.slug===unit.slug&&s.status==='available'));
 const deals=products.filter(card=>card.saleChannel!=='grail'&&available(card.slug));
 const now=new Date(),release=nextMonthlyGrailRelease(now),drop=await discoveryDrop(now).catch(()=>null);
 const matched=drop?.cards.find(card=>catalog.units.some(unit=>unit.slug===card.slug||unit.productSlug===card.slug));
 const productSlug=matched?(catalog.units.find(unit=>unit.slug===matched.slug)?.productSlug||matched.slug):null;
 const featured=products.find(card=>card.slug===productSlug)||products.find(card=>card.saleChannel==='grail'&&available(card.slug));
 const grail=featured?{card:featured,month:drop?.month||release.month,startsAt:drop?.starts_at||release.startsAt,endsAt:drop?.ends_at||null,previewOnly:!matched||!!drop?.preview_only,stock:matched?.stock||'available'}:null;
 return <MembershipShowcase deals={deals} grail={grail} initialStock={stock} now={now.toISOString()} rate={annualMembership.amount} regularRate={annualMembership.regularAmount} firstYear={membershipPromotionActive()}/>;
}
