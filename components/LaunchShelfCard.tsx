"use client";
import Link from "next/link";
import {cardUrl} from "../lib/card-url";
import {cardListingTitle} from "../lib/card-listing-title";
import {ArrowRight} from "lucide-react";
import {dollars} from "../lib/catalog";
import {AddToBag,CardBagBadge,useBag} from "./club/BagProvider";
import GradedCardImage from "./club/GradedCardImage";
import styles from "./LaunchShelfCard.module.css";

type Card = {slug:string;productSlug?:string;image:string;name:string;year:string;set:string;language:string;grade:string;grader:string;retail:number;member:number};
export function LaunchCardPrices({retail,member,slug}:{retail:number;member:number;slug?:string}) {
  const bag=useBag(),saved=slug?bag.prices[slug]:undefined;
  if(saved){retail=saved.retail;member=saved.member;}
  return <dl className={styles.pricing}>
    <div className={styles.retail}><dt>Est. Retail</dt><dd><s>{dollars(retail)}</s></dd></div>
    <div className={styles.member}><dt>Member price</dt><dd>{dollars(member)}</dd></div>
    <div className={styles.savings}><dt>Est. savings</dt><dd>{dollars(Math.floor((Math.round(retail*100)-member*100)/100))}</dd></div>
  </dl>;
}
export default function LaunchShelfCard({card,eager=false,heading="h2"}:{card:Card;eager?:boolean;heading?:"h2"|"h3"}) {
  const slug=card.productSlug||card.slug,href=cardUrl(card),Heading=heading,title=cardListingTitle(card);
  return <article className={`${styles.card} shelf-card`}>
    <Link className={styles.art} href={href} aria-label={`View ${title}, ${card.grade}`}><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grader} eager={eager}/><CardBagBadge slug={slug}/></Link>
    <p className={styles.meta}>{card.year} · {card.language} · {card.grade}</p>
    <Heading className={styles.title}><Link href={href}>{title}</Link></Heading>
    <LaunchCardPrices slug={slug} retail={card.retail} member={card.member}/>
    <Link className={styles.story} href={href}>Why we chose it <ArrowRight size={13}/></Link>
    <div className={styles.actions}><AddToBag slug={slug}/></div>
  </article>;
}
