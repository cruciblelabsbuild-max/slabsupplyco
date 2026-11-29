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
import {redirect,notFound} from "next/navigation";
import {ArrowLeft,BadgeCheck} from "lucide-react";
export const dynamic="force-dynamic";
export function generateStaticParams(){return launchCards.map(card=>({slug:card.slug}));}
export async function generateMetadata({params}:{params:Promise<{slug:string}>}){const {slug}=await params;return {title:`${(await catalogSnapshot()).units.find(card=>card.slug===slug)?.name||"Card"} · Slab Supply Co.`};}
export default async function CardPage({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params,prices=await pricingSnapshot().catch(()=>defaultCardPrices()),card=applyCardPrices((await catalogSnapshot()).units,prices).find(card=>card.slug===slug);
 if(!card)notFound();
 if(card.saleChannel==='grail'){
  const {ensureGrails}=await import('../../../../lib/grail-data'),{inventoryDb}=await import('../../../../lib/inventory-db');
  await ensureGrails();
  const available=await inventoryDb()`SELECT 1 FROM ssc_grail_drop_cards c JOIN ssc_grail_drops d ON d.month=c.drop_month WHERE c.inventory_slug=${slug} AND c.source_verified AND d.starts_at<=now() AND (d.ends_at IS NULL OR d.ends_at>now()) LIMIT 1`;
  if(!available.length)redirect('/drops');
 }
 const member=await getMember(),hasAccess=Boolean(member&&(await membershipForUser(member.id)).state==="active-test");
 return <div className="section-shell club-section-bottom">
  <Link className="club-back" href={card.saleChannel==='grail'?'/drops':'/shop'}><ArrowLeft size={14}/> Back to {card.saleChannel==='grail'?'grail drops':'member deals'}</Link>
  <div className={styles.detail}>
   <div className={styles.art}><CardBagBadge slug={card.productSlug}/><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grader} eager/></div>
   <div className={styles.copy}>
    <p className={styles.meta}>{card.year} · {card.set} · {card.language}</p>
    <h1 className={styles.title}>{card.name}</h1>
    <span className={styles.grade}><BadgeCheck size={15}/> {card.grade}</span>
    <section className={styles.note}><h2>Why we chose it</h2><p>{card.description}</p></section>
    <div className={styles.pricing}><LaunchCardPrices slug={card.productSlug} retail={card.retail} member={card.member}/></div>
    <div className={styles.actions}><BuyCardButton slug={card.productSlug} hasAccess={hasAccess}/><Link className={styles.browse} href="/shop">Continue browsing <ArrowLeft size={13}/></Link></div>
   </div>
  </div>
 </div>;
}
