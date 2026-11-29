import {pricingSnapshot} from "../lib/card-pricing-store";
import {applyCardPrices,defaultCardPrices} from "../lib/card-pricing";
import {membershipForUser} from "../lib/member-subscription";
import { redirect } from "next/navigation";
import { getMember } from "../lib/member-session";
import {randomInt} from "node:crypto";
import {catalogSnapshot} from "../lib/inventory-catalog";
import {inventoryUnitsFor} from "../lib/member-selection";
import {inventorySnapshot} from "../lib/inventory";
import HomeLanding from "./HomeLanding";
export default async function HomePage() {
  const member=await getMember();
  if(member)redirect((await membershipForUser(member.id)).state==="active-test"?"/account":"/join?checkout=continue");
  const stock=await inventorySnapshot().catch(()=>[]);
  const prices=await pricingSnapshot().catch(()=>defaultCardPrices());
  const catalog=await catalogSnapshot();
  const shelfSelection=applyCardPrices(catalog.products,prices).filter(card=>card.saleChannel!=="grail"&&inventoryUnitsFor(card.slug,catalog.units).some(unit=>!stock.some(item=>item.slug===unit.slug&&["sold","withdrawn"].includes(item.status))));
  for(let i=shelfSelection.length-1;i>0;i--){const j=randomInt(i+1);[shelfSelection[i],shelfSelection[j]]=[shelfSelection[j],shelfSelection[i]];}
  return <HomeLanding shelfSelection={shelfSelection} />;
}
