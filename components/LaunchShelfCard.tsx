"use client";
import Link from "next/link";
import {cardUrl} from "../lib/card-url";
import {ArrowRight} from "lucide-react";
import {marketComparison} from "../lib/market-comparison";
import {dollars} from "../lib/catalog";
import {AddToBag,CardBagBadge,useBag} from "./club/BagProvider";
import GradedCardImage from "./club/GradedCardImage";
import styles from "./LaunchShelfCard.module.css";

type Card = {slug:string;productSlug?:string;image:string;name:string;year:string;set:string;language:string;grade:string;grader:string;retail:number;member:number;estimateSupported?:boolean};
export function LaunchCardPrices({retail,member,slug}:{retail:number;member:number;slug?:string}) {
  const bag=useBag(),saved=slug?bag.prices[slug]:undefined;
  if(saved){retail=saved.retail;member=saved.member;}
  return <dl className={styles.pricing}>
    <div className={styles.retail}><dt>Retail</dt><dd><s>{dollars(retail)}</s></dd></div>
    <div className={styles.member}><dt>Member price</dt><dd>{dollars(member)}</dd></div>
    <div className={styles.savings}><dt>Your savings</dt><dd>{dollars(Math.floor((Math.round(retail*100)-member*100)/100))}</dd></div>
  </dl>;
}
export function MemberDealPrices({retail,member,slug,estimateSupported=false}:{retail:number;member:number;slug:string;estimateSupported?:boolean}) {
  const saved=useBag().prices[slug];
  if(saved){retail=saved.retail;member=saved.member;estimateSupported=saved.estimateSupported===true;}
  const comparison=marketComparison(retail,member,estimateSupported);
  return <dl className={`${styles.pricing} ${styles.estimatedPricing}${comparison?"":` ${styles.memberOnly}`}`}>
    {comparison&&<div className={styles.retail}><dt>Estimated market price</dt><dd>{dollars(comparison.estimate)}</dd></div>}
    <div className={styles.member}><dt>Member price</dt><dd>{dollars(member)}</dd></div>
    {comparison&&<div className={styles.savings}><dt>Estimated savings</dt><dd>{dollars(comparison.savings)}<small>{comparison.percent}% below estimated market price</small></dd></div>}
  </dl>;
}
export default function LaunchShelfCard({card,eager=false,heading="h2"}:{card:Card;eager?:boolean;heading?:"h2"|"h3"}) {
  const slug=card.productSlug||card.slug,href=cardUrl(card),Heading=heading;
  return <article className={`${styles.card} shelf-card`}>
    <Link className={styles.art} href={href} aria-label={`View ${card.name}, ${card.grade}`}><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grader} eager={eager}/><CardBagBadge slug={slug}/></Link>
    <p className={styles.meta}>{card.year} · {card.language} · {card.grade}</p>
    <Heading className={styles.title}><Link href={href}>{card.name}</Link></Heading>
    <MemberDealPrices slug={slug} retail={card.retail} member={card.member} estimateSupported={card.estimateSupported}/>
    <Link className={styles.story} href={href}>Why we chose it <ArrowRight size={13}/></Link>
    <div className={styles.actions}><AddToBag slug={slug}/></div>
  </article>;
}
