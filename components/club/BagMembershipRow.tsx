import {Check} from "lucide-react";
import {SlabSupplyMark} from "../../app/Logo";

export default function BagMembershipRow({included}:{included:boolean}) {
 if(!included)return null;
 return <article className="bag-item bag-membership-item" aria-label="Annual Slab Supply Membership">
  <div className="bag-membership-icon" aria-hidden="true"><SlabSupplyMark/></div>
  <div><h2 className="bag-membership-title">Annual Slab Supply Membership</h2>
   <ul className="bag-membership-benefits">
    <li><Check size={13} aria-hidden="true"/><span>Below retail prices on eligible graded Pokémon cards</span></li>
    <li><Check size={13} aria-hidden="true"/><span>Up to 100% of fair market value in store credit on eligible trades</span></li>
    <li><Check size={13} aria-hidden="true"/><span>Member-only grail drops every month</span></li>
    <li><Check size={13} aria-hidden="true"/><span>Select member perks, including one Collect-A-Con ticket per membership year</span></li>
   </ul>
  </div>
 </article>;
}
