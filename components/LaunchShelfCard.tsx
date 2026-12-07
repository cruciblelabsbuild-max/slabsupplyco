"use client";
import Link from "next/link";
import {useLayoutEffect,useRef} from "react";
import {usePriceConfirmation} from "./club/PriceConfirmation";
import {appliedPriceCheck} from "../lib/price-confirmation-core";
import {cardUrl} from "../lib/card-url";
import {ArrowRight} from "lucide-react";
import {dollars} from "../lib/catalog";
import {AddToBag,CardBagBadge,useBag} from "./club/BagProvider";
import GradedCardImage from "./club/GradedCardImage";
import styles from "./LaunchShelfCard.module.css";

type Card = {slug:string;productSlug?:string;image:string;name:string;year:string;set:string;language:string;grade:string;grader:string;retail:number;member:number};
export function LaunchCardPrices({retail,member,slug,priceCheck=false}:{retail:number;member:number;slug?:string;priceCheck?:boolean}) {
  const bag=useBag(),saved=slug?bag.standardPrices[slug]:undefined,offer=slug?bag.priceChecks[slug]:undefined;
  const applied=!!(priceCheck&&slug&&!bag.priceCheckHolds[slug]&&appliedPriceCheck(slug,offer,saved));
  if(saved){retail=saved.retail;member=applied?offer!.finalCents/100:saved.member;}
  const savings=applied?(Math.round(retail*100)-Math.round(member*100))/100:Math.floor((Math.round(retail*100)-member*100)/100);
  const confirmation=usePriceConfirmation(),acknowledge=confirmation?.rendered,memberAmount=useRef<HTMLSpanElement>(null),savingsAmount=useRef<HTMLSpanElement>(null);
  useLayoutEffect(()=>{
   acknowledge?.(applied&&memberAmount.current&&savingsAmount.current?{memberCents:Math.round(member*100),savingsCents:Math.round(savings*100),member:memberAmount.current,savings:savingsAmount.current}:null);
   return ()=>acknowledge?.(null);
  },[acknowledge,applied,member,savings,slug]);
  const memberVisible=!applied||confirmation?.revealed?.member!==false,savingsVisible=!applied||confirmation?.revealed?.savings!==false;
  const oldMember=saved?.member??member,oldSavings=Math.floor((Math.round(retail*100)-Math.round(oldMember*100))/100);
  return <dl className={styles.pricing}>
    <div className={styles.retail}><dt>Est. Retail</dt><dd><s>{dollars(retail)}</s></dd></div>
    <div className={styles.member}><dt>Member price</dt><dd><span className={styles.amount}>{applied&&<span aria-hidden={memberVisible} style={{visibility:memberVisible?"hidden":"visible"}}>{dollars(oldMember)}</span>}<span ref={memberAmount} data-price-amount="member" aria-hidden={!memberVisible} style={{visibility:memberVisible?"visible":"hidden"}}>{dollars(member)}</span></span></dd></div>
    <div className={styles.savings}><dt>Est. savings</dt><dd><span className={styles.amount}>{applied&&<span aria-hidden={savingsVisible} style={{visibility:savingsVisible?"hidden":"visible"}}>{dollars(oldSavings)}</span>}<span ref={savingsAmount} data-price-amount="savings" aria-hidden={!savingsVisible} style={{visibility:savingsVisible?"visible":"hidden"}}>{dollars(savings)}</span></span></dd></div>
  </dl>;
}
export default function LaunchShelfCard({card,eager=false,heading="h2",priceCheck=false}:{card:Card;eager?:boolean;heading?:"h2"|"h3";priceCheck?:boolean}) {
  const slug=card.productSlug||card.slug,href=cardUrl(card),Heading=heading;
  return <article className={`${styles.card} shelf-card`}>
    <Link className={styles.art} href={href} aria-label={`View ${card.name}, ${card.grade}`}><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grader} eager={eager}/><CardBagBadge slug={slug}/></Link>
    <p className={styles.meta}>{card.year} · {card.language} · {card.grade}{slug==="launch-starters"&&" · Sequential"}</p>
    <Heading className={styles.title}><Link href={href}>{card.name}</Link></Heading>
    <LaunchCardPrices priceCheck={priceCheck} slug={slug} retail={card.retail} member={card.member}/>
    <Link className={styles.story} href={href}>Why we chose it <ArrowRight size={13}/></Link>
    <div className={styles.actions}><AddToBag slug={slug}/></div>
  </article>;
}
