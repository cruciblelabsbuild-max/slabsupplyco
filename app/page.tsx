import {discoveryDrop} from "../lib/grail-discovery";
import {nextMonthlyGrailRelease} from "../lib/grail-release";
import {pricingSnapshot} from "../lib/card-pricing-store";
import {applyCardPrices,defaultCardPrices} from "../lib/card-pricing";
import {membershipForUser} from "../lib/member-subscription";
import { redirect } from "next/navigation";
import { getMember } from "../lib/member-session";
import {catalogSnapshot} from "../lib/inventory-catalog";
import {inventoryUnitsFor} from "../lib/member-selection";
import {inventorySnapshot} from "../lib/inventory";
import HomeLanding from "./HomeLanding";
import {membershipExamples} from "../lib/membership-examples";
import {randomInt} from "node:crypto";
import {homepageShelfOrder} from "../lib/homepage-shelf";
export default async function HomePage() {
  const member=await getMember();
  if(member&&(await membershipForUser(member.id)).state==="active-test")redirect("/account");
  const stock=await inventorySnapshot().catch(()=>[]);
  const prices=await pricingSnapshot().catch(()=>defaultCardPrices());
  const catalog=await catalogSnapshot();
  const shelfSelection=applyCardPrices(catalog.products,prices).filter(card=>card.saleChannel!=="grail"&&inventoryUnitsFor(card.slug,catalog.units).some(unit=>!stock.some(item=>item.slug===unit.slug&&["sold","withdrawn"].includes(item.status))));

  const now=new Date(),drop=await discoveryDrop(now).catch(()=>null);
  const card=drop?.cards[0]??applyCardPrices(catalog.products,prices).find(card=>card.saleChannel==="grail"&&inventoryUnitsFor(card.slug,catalog.units).some(unit=>stock.some(item=>item.slug===unit.slug&&item.status==="available")));
  const homeGrail=card?{card,month:drop?.month||nextMonthlyGrailRelease(now).month,startsAt:drop?.starts_at||nextMonthlyGrailRelease(now).startsAt,now:now.toISOString()}:null;
  return <HomeLanding shelfSelection={homepageShelfOrder(shelfSelection,randomInt)} homeGrail={homeGrail} valueExamples={membershipExamples(catalog,stock,prices,drop,now)} />;
}
