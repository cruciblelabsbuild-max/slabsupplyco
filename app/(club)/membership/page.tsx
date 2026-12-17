import MembershipShowcase from '../../../components/MembershipShowcase';
import {catalogSnapshot} from '../../../lib/inventory-catalog';
import {inventorySnapshot} from '../../../lib/inventory';
import {pricingSnapshot} from '../../../lib/card-pricing-store';
import {discoveryDrop} from '../../../lib/grail-discovery';
import {membershipExamples} from '../../../lib/membership-examples';
import {selectedMembershipPlan} from '../../../lib/membership-plan';
export const metadata={title:'Membership · Slab Supply Co.'};
export default async function MembershipPage({searchParams}:{searchParams:Promise<{plan?:string}>}){
 const plan=selectedMembershipPlan((await searchParams).plan);
 const [catalog,stock,prices]=await Promise.all([catalogSnapshot(),inventorySnapshot(),pricingSnapshot()]);
 const now=new Date(),drop=await discoveryDrop(now).catch(()=>null);
 return <MembershipShowcase examples={membershipExamples(catalog,stock,prices,drop,now)} initialPlan={plan} key={plan}/>;
}
