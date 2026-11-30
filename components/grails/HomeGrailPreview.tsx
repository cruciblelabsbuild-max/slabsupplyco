"use client";
import {useEffect,useState} from 'react';
import GradedCardImage from '../club/GradedCardImage';
import {LaunchCardPrices} from '../LaunchShelfCard';
import Link from 'next/link';
import {ArrowRight} from 'lucide-react';
import {grailMonthLabel} from '../../lib/grail-presentation';
import {countdown} from '../../lib/grail-release';
import type {ConfirmedGrail} from '../../lib/grail-data';
import styles from './home-grail-preview.module.css';
export type HomeGrailFeature={card:Pick<ConfirmedGrail,'slug'|'image'|'name'|'grade'|'retail'|'member'>;month:string;startsAt:string;now:string};
export default function HomeGrailPreview({card,month,startsAt,now}:HomeGrailFeature){
 const [clock,setClock]=useState(now);
 useEffect(()=>{const timer=setInterval(()=>setClock(new Date().toISOString()),1000);return()=>clearInterval(timer);},[]);
 const remaining=countdown(startsAt,new Date(clock));
 const released=Date.parse(clock)>=Date.parse(startsAt);
 return <div className={`grail-visual ${styles.visual}`} aria-label={`This month’s grail: ${card.name}, ${card.grade}`}>
  <div className={`grail-card grail-card-two ${styles.card}`}><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grade.split(' ')[0]}/></div>
  <div className={styles.details}><div className={styles.detailHeading}><div><span className={styles.month}>{grailMonthLabel(month)}’s drop</span><p>{card.name} · {card.grade}</p></div><Link className="button button-light" href="/join">Get access <ArrowRight size={16}/></Link></div><LaunchCardPrices slug={card.slug} retail={card.retail} member={card.member}/></div>
  <div className={`drop-seal ${styles.countdown}`} role="timer" aria-label={released?'Grail drop is open':`Grail drop in ${remaining.days} days, ${remaining.hours} hours and ${remaining.minutes} minutes`}><span>{released?'THE DROP':'NEXT DROP IN'}</span>{released?<b>NOW OPEN</b>:<><b>{remaining.days}d {remaining.hours}h</b><b>{remaining.minutes}m {remaining.seconds}s</b></>}</div>
 </div>;
}
