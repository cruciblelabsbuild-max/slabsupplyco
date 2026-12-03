import styles from "./GradedCardImage.module.css";

type Props = {image:string;name:string;grade:string;grader:string;eager?:boolean};
export default function GradedCardImage({image,name,grade,grader,eager=false}:Props) {
  if(image==="/cards/launch/starters.webp") return <div className={styles.trio} aria-label="Three sequential Japanese PSA 10 starter slabs">{[
    {image:"bulbasaur",name:"Bulbasaur #050"},
    {image:"starter-charmander",name:"Charmander #051"},
    {image:"squirtle",name:"Squirtle #052"},
  ].map(card=><GradedCardImage key={card.image} image={`/cards/launch/${card.image}.webp?v=20261127`} name={card.name} grade={grade} grader={grader} eager={eager}/>)}</div>;
  const source=image==="/cards/grails/charizard-topsun-blue-back.webp"?`${image}?v=20261129-photo2`:image;
  const trimTopsunScan=image.split("?")[0]==="/cards/grails/charizard-topsun-blue-back.webp";
  const trimPikachuScan=image.split("?")[0]==="/cards/launch/pika.webp";
  const roundArtwork=/^(Topsun Charizard|Rocket[’']s Zapdos|Dark Gyarados|Poliwrath|Pidgeot|Kabutops)\b/.test(name);
  return <div className={styles.holder}>
    <div className={styles.label} aria-hidden="true"><div className={styles.identity}><strong>{name.split(" #")[0]}</strong><span>{grade}</span></div>
      <svg className={styles.mark} viewBox="0 0 58 56" focusable="false">
        <g transform="rotate(-9 20 29)"><rect x="5" y="8" width="32" height="43" rx="6" fill="var(--sage)"/><rect x="9" y="12" width="24" height="7" rx="2" fill="#f1e4c8"/><rect x="9" y="23" width="24" height="23" rx="2" fill="#8eae9d"/></g>
        <rect x="18" y="4" width="35" height="47" rx="7" fill="var(--paper)" stroke="var(--forest)" strokeWidth="1.7"/><rect x="22" y="8" width="27" height="9" rx="2.5" fill="var(--coral)"/><circle cx="27" cy="12.5" r="1.5" fill="var(--cream)"/><path d="M30 11.2h15M30 14h10" stroke="var(--cream)" strokeLinecap="round"/><rect x="22" y="21" width="27" height="25" rx="3" fill="var(--forest)"/><path d="M27 37c3.6-8.5 12.1-12.2 18-8.4 5.8 3.8 2.1 11.9-5.2 13.1-7.4 1.2-13.9-5.2-10.5-10.4 3.2-5 12.2-5.9 16.6-.8" fill="none" stroke="rgba(244,239,228,.5)" strokeWidth="1.1" strokeLinecap="round"/><path d="m37.2 25.2 1.2 3.2 3.2 1.2-3.2 1.2-1.2 3.2-1.2-3.2-3.2-1.2 3.2-1.2 1.2-3.2Z" fill="#f5c976"/>
      </svg></div>
    <div className={`${styles.image}${roundArtwork ? ` ${styles.roundedArtwork}` : ""}`}>{trimTopsunScan ? <svg className={styles.trimmedScan} viewBox="5 3 482 706" role="img" aria-label={`${name}, ${grade}`}>
      <image href={source} width="492" height="713" style={{clipPath:"path('M29 3H463Q487 3 487 27V685Q487 709 463 709H29Q5 709 5 685V27Q5 3 29 3Z')"}}/>
    </svg> : trimPikachuScan ? <svg className={styles.trimmedScan} viewBox="21 31 562 783" role="img" aria-label={`${name}, ${grade}`}>
      <image href={source} width="600" height="825" style={{clipPath:"path('M51 31H553Q583 31 583 61V784Q583 814 553 814H51Q21 814 21 784V61Q21 31 51 31Z')"}}/>
    </svg> : <img src={source} alt={`${name}, ${grade}`} width={600} height={825} loading={eager?"eager":"lazy"}/>}</div>
  </div>;
}
