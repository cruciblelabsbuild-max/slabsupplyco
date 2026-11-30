import {Leaf,Flame,Droplets,Zap,Moon,Snowflake,Feather,Mountain} from 'lucide-react';
import GradedCardImage from './club/GradedCardImage';
import styles from './home-hero-cards.module.css';
const symbols=[Leaf,Flame,Droplets,Zap,Moon,Snowflake,Feather,Mountain];
export default function HomeHeroCards(){
 return <div className={`hero-visual ${styles.visual}`} aria-label="Editorial picks: Grey Felt Hat Pikachu, Neo Genesis Lugia, and Flareon EX">
  <div className={styles.backdrop} aria-hidden="true">{symbols.map((Icon,i)=><Icon key={i} className={styles.symbol} size={44} strokeWidth={1.2}/>)}</div>
  <div className={`${styles.card} ${styles.lugia}`}><GradedCardImage image="/cards/grails/lugia-neo-genesis.webp" name="Neo Genesis Lugia #9" grade="PSA 8" grader="PSA" eager/></div>
  <div className={`${styles.card} ${styles.flareon}`}><GradedCardImage image="/cards/launch/flareon.webp" name="Flareon EX #RC28/RC32 · Full Art" grade="PSA 9" grader="PSA" eager/></div>
  <div className={`${styles.card} ${styles.pikachu}`}><GradedCardImage image="/cards/grails/pikachu-grey-felt.webp" name="Pikachu with Grey Felt Hat" grade="PSA 10" grader="PSA" eager/></div>
 </div>;
}
