import ProductVisibility from "../../../../components/club/ProductVisibility";
import {inventorySnapshot} from "../../../../lib/inventory";
import {productRemovedFromSale} from "../../../../lib/product-visibility";
import {pricingSnapshot} from "../../../../lib/card-pricing-store";
import {applyCardPrices,defaultCardPrices} from "../../../../lib/card-pricing";
import Link from "next/link";
import {CardBagBadge} from "../../../../components/club/BagProvider";
import {MemberDealPrices} from "../../../../components/LaunchShelfCard";
import styles from "../../../../components/LaunchCardDetail.module.css";
import BuyCardButton from "../../../../components/club/BuyCardButton";
import {catalogSnapshot} from "../../../../lib/inventory-catalog";
import {launchCards} from "../../../../lib/launch-inventory";
import {getMember} from "../../../../lib/member-session";
import {membershipForUser} from "../../../../lib/member-subscription";
import GradedCardImage from "../../../../components/club/GradedCardImage";
import {cardUrl,cardUrlSlug,resolveCardAddress} from "../../../../lib/card-url";
import {redirect,permanentRedirect,notFound} from "next/navigation";
import {ArrowLeft,BadgeCheck} from "lucide-react";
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
   <div className={styles.imageColumn}>
    <div className={styles.art}><CardBagBadge slug={card.productSlug}/><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grader} eager/></div>
    <section className={styles.explanation}><h2>About the image</h2><p>We use representative images and keep individual certification numbers private. You’ll receive the card, edition, grading company, and grade shown in the listing, in its original certified holder. The certification number and small visual details may vary.</p></section>
   </div>
   <div className={styles.copy}>
    <p className={styles.meta}>{card.year} · {card.set} · {card.language}</p>
    <h1 className={styles.title}>{card.name}</h1>
    <span className={styles.grade}><BadgeCheck size={15}/> {card.grade}</span>
    <section className={styles.note}><h2>Why we chose it</h2><p>{card.description}</p></section>
    <div className={styles.pricing}><MemberDealPrices slug={card.productSlug} retail={card.retail} member={card.member} estimateSupported={prices[card.productSlug]?.estimateSupported}/></div>
    <section className={styles.explanation}><h2>How we estimate market price</h2><p>We review completed sales for the same card, edition, language, grading company, and grade. We save that estimate when we review pricing, and it can change as new sales come in.</p></section>
    <div className={styles.actions}><BuyCardButton slug={card.productSlug} hasAccess={hasAccess}/></div>
   </div>
  </div>
 </div></ProductVisibility>;
}
