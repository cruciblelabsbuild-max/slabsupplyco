import styles from "./GradedCardImage.module.css";

type Props = {image:string;name:string;grade:string;grader:string;eager?:boolean};
export default function GradedCardImage({image,name,grade,grader,eager=false}:Props) {
  if(image==="/cards/launch/starters.webp") return <div className={styles.trio} aria-label="Three sequential Japanese PSA 10 starter slabs">{[
    {image:"bulbasaur",name:"Bulbasaur #050"},
    {image:"starter-charmander",name:"Charmander #051"},
    {image:"squirtle",name:"Squirtle #052"},
  ].map(card=><GradedCardImage key={card.image} image={`/cards/launch/${card.image}.webp`} name={card.name} grade={grade} grader={grader} eager={eager}/>)}</div>;
  return <div className={styles.holder}>
    <div className={styles.label} aria-hidden="true"><span>MEMBER SHELF</span><strong>{grade}</strong><small>SLAB SUPPLY CO.</small></div>
    <div className={styles.image}><img src={image} alt={`${name}, ${grade}`} width={600} height={825} loading={eager?"eager":"lazy"}/></div>
  </div>;
}
