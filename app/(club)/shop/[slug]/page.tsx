import PriceConfirmation from "../../../../components/club/PriceConfirmation";
import PriceCheck from "../../../../components/club/PriceCheck";
import ProductVisibility from "../../../../components/club/ProductVisibility";
import {inventorySnapshot} from "../../../../lib/inventory";
import {productRemovedFromSale} from "../../../../lib/product-visibility";
import {pricingSnapshot} from "../../../../lib/card-pricing-store";
import {applyCardPrices,defaultCardPrices} from "../../../../lib/card-pricing";
import Link from "next/link";
import {CardBagBadge} from "../../../../components/club/BagProvider";
import {LaunchCardPrices} from "../../../../components/LaunchShelfCard";
import styles from "../../../../components/LaunchCardDetail.module.css";
import BuyCardButton from "../../../../components/club/BuyCardButton";
import {catalogSnapshot} from "../../../../lib/inventory-catalog";
import {launchCards} from "../../../../lib/launch-inventory";
import {getMember} from "../../../../lib/member-session";
import {membershipForUser} from "../../../../lib/member-subscription";
import GradedCardImage from "../../../../components/club/GradedCardImage";
import {cardUrl,cardUrlSlug,resolveCardAddress} from "../../../../lib/card-url";
import {redirect,permanentRedirect,notFound} from "next/navigation";
import {ArrowLeft,BadgeCheck,ListOrdered} from "lucide-react";
export const dynamic="force-dynamic";
export function generateStaticParams(){return launchCards.map(card=>({slug:cardUrlSlug(card)}));}
export async function generateMetadata({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params,card=resolveCardAddress((await catalogSnapshot()).units,slug);
 return {title:`${card?.name||"Card"} · Slab Supply Co.`,...(card?{alternates:{canonical:`https://www.slabsupply.co${cardUrl(card)}`}}:{})};
}
export default async function CardPage({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {slug}=await params,prices=await pricingSnapshot().catch(()=>defaultCardPrices()),card=resolveCardAddress(applyCardPrices((await catalogSnapshot()).units,prices),slug);
 if(!card)notFound();
 if(slug!==cardUrlSlug(card)){
  const query=new URLSearchParams();for(const [key,value] of Object.entries(await searchParams)){for(const item of Array.isArray(value)?value:value===undefined?[]:[value])query.append(key,item);}
  permanentRedirect(cardUrl(card)+(query.size?`?${query}`:''));
 }
 if(card.saleChannel==='grail'){
  const {ensureGrails}=await import('../../../../lib/grail-data'),{inventoryDb}=await import('../../../../lib/inventory-db');
  await ensureGrails();
  const available=await inventoryDb()`SELECT 1 FROM ssc_grail_drop_cards c JOIN ssc_grail_drops d ON d.month=c.drop_month WHERE c.inventory_slug=${card.slug} AND c.source_verified AND d.starts_at<=now() AND (d.ends_at IS NULL OR d.ends_at>now()) LIMIT 1`;
  if(!available.length)redirect('/drops');
 }
 const selection=(await catalogSnapshot()).units,stock=await inventorySnapshot().catch(()=>[]);
 if(productRemovedFromSale(card.productSlug,selection,stock))redirect('/shop');
 const member=await getMember(),hasAccess=Boolean(member&&(await membershipForUser(member.id)).state==="active-test");
 return <ProductVisibility slug={card.productSlug}><div className="section-shell club-section-bottom">
  <Link className="club-back" href={card.saleChannel==='grail'?'/drops':'/shop'}><ArrowLeft size={14}/> Back to {card.saleChannel==='grail'?'grail drops':'member deals'}</Link>
  <div className={styles.detail}>
   <div className={styles.art}><CardBagBadge slug={card.productSlug}/><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grader} eager/></div>
   <PriceConfirmation key={card.productSlug} slug={card.productSlug} className={styles.copy}>
    <p className={styles.meta}>{card.year} · {card.set} · {card.language}</p>
    <h1 className={styles.title}>{card.name}</h1>
    <div className={styles.labels}><span className={styles.grade}><BadgeCheck size={15} aria-hidden="true"/> {card.grade}</span>{card.productSlug==="launch-starters"&&<span className={styles.grade}><ListOrdered size={15} aria-hidden="true"/> Sequential</span>}</div>
    <section className={styles.note}><h2>Why we chose it</h2><p>{card.description}</p></section>
    <div className={styles.pricing}><LaunchCardPrices priceCheck slug={card.productSlug} retail={card.retail} member={card.member}/></div>
    <div className={styles.actions}><BuyCardButton slug={card.productSlug} hasAccess={hasAccess}/>{card.saleChannel!=="grail"&&<PriceCheck slug={card.productSlug}/>}{card.saleChannel!=="grail"&&<details className={styles.imageNote}><summary>About our prices</summary><p>We review confirmed sales and current listings to estimate retail prices. Your member price and estimated savings are shown on each listing. Estimates reflect our latest pricing review and may change as the market moves.</p></details>}<details className={styles.imageNote}><summary>About our cards</summary><p>We use representative images to keep individual certification numbers private. Using one image for matching copies also saves us the cost of photographing and listing each slab separately, which helps keep member prices lower. Cards ship in original certified holders and match the listing’s card, edition, grading company, and grade. Small visual details may vary.</p></details></div>
   </PriceConfirmation>
  </div>
 </div></ProductVisibility>;
}
