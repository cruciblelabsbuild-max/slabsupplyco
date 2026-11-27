import Link from "next/link";
import {CardBagBadge} from "../../../../components/club/BagProvider";
import CardPricing from "../../../../components/CardPricing";
import BuyCardButton from "../../../../components/club/BuyCardButton";
import {memberSelection} from "../../../../lib/member-selection";
import {launchCards} from "../../../../lib/launch-inventory";
import {getMember} from "../../../../lib/member-session";
import {membershipForUser} from "../../../../lib/member-subscription";
import GradedCardImage from "../../../../components/club/GradedCardImage";
import {notFound} from "next/navigation";
import {ArrowLeft,BadgeCheck} from "lucide-react";
import {dollars} from "../../../../lib/catalog";
export const dynamic="force-dynamic";
export function generateStaticParams(){return launchCards.map(card=>({slug:card.slug}));}
export async function generateMetadata({params}:{params:Promise<{slug:string}>}){const {slug}=await params;return {title:`${memberSelection.find(card=>card.slug===slug)?.name||"Card"} · Slab Supply Co.`};}
export default async function CardPage({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params,card=memberSelection.find(card=>card.slug===slug);
 if(!card)notFound();
 const member=await getMember(),hasAccess=Boolean(member&&(await membershipForUser(member.id)).state==="active-test");
 return <div className="section-shell club-section-bottom"><Link className="club-back" href="/shop"><ArrowLeft size={14}/> Back to member deals</Link><div className="club-detail selection-detail"><div className="club-detail-art"><CardBagBadge slug={card.productSlug}/><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grader} eager/></div><div className="club-detail-copy"><p className="eyebrow">{card.year} · {card.set} · {card.language}</p><h1>{card.name}</h1><span className="club-grade"><BadgeCheck size={15}/> {card.grade}</span><p className="club-detail-description">{card.description}</p><CardPricing retail={dollars(card.retail)} member={dollars(card.member)} savings={dollars(Math.round((card.retail-card.member)*100)/100)}/><BuyCardButton slug={card.productSlug} hasAccess={hasAccess}/><Link className="club-text-link" href="/shop">Continue browsing</Link><details className="card-reference"><summary>Retail reference</summary><p>This reference uses a documented comparable sale, rather than a market average. Member price is 8% less, rounded to the nearest cent.</p><p>{card.reference.basis}</p><p>{card.reference.soldAt?`Sale date: ${card.reference.soldAt}. `:""}Reviewed {card.reference.checkedAt}. <a href={card.reference.url} target="_blank" rel="noreferrer">View {card.reference.source}</a></p><p>Artwork shown. Your purchase is for the card and grade listed; certification numbers vary by copy.</p></details></div></div></div>;
}
