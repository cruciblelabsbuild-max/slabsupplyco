"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, LockKeyhole, Search } from "lucide-react";
import BuyCardButton from "./BuyCardButton";
import {useBag,CardBagBadge} from "./BagProvider";
import ProductCardDetails from "../ProductCardDetails";
import {compareCatalogCards} from "../../lib/catalog-sort";
import GradedCardImage from "./GradedCardImage";
export type SelectionCard = { slug: string; productSlug: string; collectorNote: string; language:string; image: string; name: string; year: string; set: string; grade: string; grader: string; gradeNumber: number; retail: number; member: number; description: string };
export default function Catalog({ selection, hasAccess }: { selection: readonly SelectionCard[]; hasAccess: boolean }) {
  const bag=useBag();
  const sold=new Set(bag.stock.filter(item=>item.status==="sold").map(item=>item.slug));
  const [grader, setGrader] = useState("All graders");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("savings");
  const listings = [...new Map(selection.filter(card=>!sold.has(card.slug)).map(card=>[card.productSlug,card])).values()];
  const cards = listings.filter(card => (grader === "All graders" || card.grader === grader) && `${card.name} ${card.set} ${card.grade} ${card.language}`.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>compareCatalogCards(a,b,sort));
  return <>
    {!hasAccess && <div className="catalog-member-access"><span><LockKeyhole size={17} /> Member access</span><Link className="button button-small" href="/join">Become a member <ArrowRight size={15} /></Link></div>}
    <div className="catalog-tools"><div className="catalog-tabs" role="group" aria-label="Grading companies">{["All graders", ...new Set(selection.map(card=>card.grader))].map(tab => <button type="button" key={tab} aria-pressed={grader === tab} onClick={() => setGrader(tab)}>{tab}</button>)}</div><label className="catalog-search"><Search size={16} /><span className="sr-only">Search cards</span><input type="search" placeholder="Find your next card" value={search} onChange={e => setSearch(e.target.value)} /></label><label className="catalog-sort"><span className="sr-only">Sort cards</span><select value={sort} onChange={e => setSort(e.target.value)}><option value="savings">Most savings</option><option value="curated">Curated order</option><option value="low">Member price: low to high</option><option value="high">Member price: high to low</option></select></label></div>
    <p className="catalog-count" aria-live="polite">{cards.length} {cards.length === 1 ? "card" : "cards"}</p>
    <p className="shelf-note">Member prices are 8% below the documented retail reference. Each card’s page includes the sale source and collector’s note. Artwork shown; certification numbers vary by copy.</p>
    <div className="club-catalog-grid selection-grid">{cards.map((card, index) => <article className="club-product" key={card.slug}><Link className="club-product-art" href={`/shop/${card.productSlug}`} aria-label={`View ${card.name}, ${card.grade}`}><CardBagBadge slug={card.slug}/><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grader} eager={index < 3} /></Link><div className="club-product-copy"><ProductCardDetails card={card} href={`/shop/${card.productSlug}`} /><p className="collector-card-note">{card.collectorNote} <Link href={`/shop/${card.productSlug}`}>Why it’s on the shelf <ArrowRight size={12}/></Link></p><BuyCardButton slug={card.productSlug} hasAccess={hasAccess}/></div></article>)}</div>
    {cards.length === 0 && <div className="club-empty"><h2>No cards found.</h2><p>Try a different name or grader.</p><button className="button" onClick={() => { setSearch(""); setGrader("All graders"); }}>Show all cards</button></div>}
  </>;
}
