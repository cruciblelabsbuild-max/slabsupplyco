"use client";
import {useEffect,useState} from 'react';
import GradedCardImage from '../club/GradedCardImage';
import {LaunchCardPrices} from '../LaunchShelfCard';
import {countdown} from '../../lib/grail-release';
import type {ConfirmedGrail} from '../../lib/grail-data';
import styles from './home-grail-preview.module.css';
export type HomeGrailFeature={card:Pick<ConfirmedGrail,'slug'|'image'|'name'|'grade'|'retail'|'member'>;startsAt:string;now:string};
export default function HomeGrailPreview({card,startsAt,now}:HomeGrailFeature){
 const [clock,setClock]=useState(now);
 useEffect(()=>{const timer=setInterval(()=>setClock(new Date().toISOString()),1000);return()=>clearInterval(timer);},[]);
 const remaining=countdown(startsAt,new Date(clock));
 const released=Date.parse(clock)>=Date.parse(startsAt);
 return <div className={`grail-visual ${styles.visual}`} aria-label={`This month’s grail: ${card.name}, ${card.grade}`}>
  <div className={`grail-card grail-card-one ${styles.card}`}><GradedCardImage image="/cards/grails/lugia-neo-genesis.webp" name="Neo Genesis Lugia #9" grade="PSA 8" grader="PSA"/></div>
  <div className={`grail-card grail-card-two ${styles.card}`}><GradedCardImage image={card.image} name={card.name} grade={card.grade} grader={card.grade.split(' ')[0]}/></div>
  <div className={`grail-card grail-card-three ${styles.card}`}><GradedCardImage image="/cards/grails/pikachu-grey-felt.webp" name="Pikachu with Grey Felt Hat" grade="PSA 10" grader="PSA"/></div>
  <div className={styles.details}><p>{card.name} · {card.grade}</p><LaunchCardPrices slug={card.slug} retail={card.retail} member={card.member}/></div>
  <div className={`drop-seal ${styles.countdown}`} role="timer" aria-label={released?'Grail drop is open':`Grail drop in ${remaining.days} days, ${remaining.hours} hours and ${remaining.minutes} minutes`}><span>{released?'THE DROP':'NEXT DROP IN'}</span>{released?<b>NOW OPEN</b>:<><b>{remaining.days}d {remaining.hours}h</b><b>{remaining.minutes}m {remaining.seconds}s</b></>}</div>
 </div>;
}
