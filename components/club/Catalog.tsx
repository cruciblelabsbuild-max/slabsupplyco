"use client";
import {applyCardPrices} from "../../lib/card-pricing";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, LockKeyhole, Search } from "lucide-react";
import {useBag} from "./BagProvider";
import {compareCatalogCards} from "../../lib/catalog-sort";
import LaunchShelfCard from "../LaunchShelfCard";
import shelfStyles from "../LaunchShelfCard.module.css";
export type SelectionCard = { slug: string; productSlug: string; collectorNote: string; language:string; image: string; name: string; year: string; set: string; grade: string; grader: string; gradeNumber: number; retail: number; member: number; description: string };
export default function Catalog({ selection, hasAccess }: { selection: readonly SelectionCard[]; hasAccess: boolean }) {
  const bag=useBag();
  const sold=new Set(bag.stock.filter(item=>["sold","withdrawn"].includes(item.status)).map(item=>item.slug));
  const [grader, setGrader] = useState("All graders");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("savings");
  const listings = [...new Map((bag.stockReady?bag.selection:selection).filter(card=>!('saleChannel' in card&&card.saleChannel==='grail')&&!sold.has(card.slug)).map(card=>[card.productSlug,card])).values()];
  const cards = applyCardPrices(listings,bag.prices).filter(card => (grader === "All graders" || card.grader === grader) && `${card.name} ${card.set} ${card.grade} ${card.language}`.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>compareCatalogCards(a,b,sort));
  return <>
    {!hasAccess && <div className="catalog-member-access"><span><LockKeyhole size={17} /> Member access</span><Link className="button button-small" href="/join">Become a member <ArrowRight size={15} /></Link></div>}
    <div className="catalog-tools"><div className="catalog-tabs" role="group" aria-label="Grading companies">{["All graders", ...new Set(selection.map(card=>card.grader))].map(tab => <button type="button" key={tab} aria-pressed={grader === tab} onClick={() => setGrader(tab)}>{tab}</button>)}</div><label className="catalog-search"><Search size={16} /><span className="sr-only">Search cards</span><input type="search" placeholder="Find your next card" value={search} onChange={e => setSearch(e.target.value)} /></label><label className="catalog-sort"><span className="sr-only">Sort cards</span><select value={sort} onChange={e => setSort(e.target.value)}><option value="savings">Most savings</option><option value="curated">Curated order</option><option value="low">Member price: low to high</option><option value="high">Member price: high to low</option></select></label></div>
    <p className="sr-only" aria-live="polite">{cards.length} {cards.length === 1 ? "card" : "cards"}</p>
    <div className={shelfStyles.grid}>{cards.map((card,index)=><LaunchShelfCard priceCheck key={card.productSlug} card={card} eager={index<4}/>)}</div>
    {cards.length === 0 && <div className="club-empty"><h2>No cards found.</h2><p>Try a different name or grader.</p><button className="button" onClick={() => { setSearch(""); setGrader("All graders"); }}>Show all cards</button></div>}
  </>;
}
