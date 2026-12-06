"use client";
import {useRef,useState,type KeyboardEvent} from 'react';
import {ArrowRight} from 'lucide-react';
import GradedCardImage from './club/GradedCardImage';
import Logo from '../app/Logo';
import styles from './home-trade-section.module.css';

// Editorial trade examples supplied for this section; these are not shop inventory or quotes.
const examples=[
 {name:'Dark Dragonite Holo #5/82',set:'Team Rocket Unlimited',grade:'PSA 8',image:'dark-dragonite',value:280},
 {name:'Milotic ex Holo #96/106',set:'EX Emerald',grade:'PSA 7',image:'milotic-ex',value:600},
 {name:'Ninetales #199/197',set:'Obsidian Flames',grade:'PSA 9',image:'ninetales',value:29},
 {name:'Magikarp #203/193',set:'Paldea Evolved · Unstamped',grade:'PSA 9',image:'magikarp',value:286},
];
const money=(value:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Math.round(value));
export default function HomeTradeSection({onRequestQuote}:{onRequestQuote:()=>void}){
 const [selected,setSelected]=useState(0),buttons=useRef<(HTMLButtonElement|null)[]>([]);
 const card=examples[selected];
 function navigate(event:KeyboardEvent<HTMLButtonElement>,index:number){
  const offset=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:event.key==='ArrowDown'?2:event.key==='ArrowUp'?-2:null;
  const next=event.key==='Home'?0:event.key==='End'?examples.length-1:offset!==null?(index+offset+examples.length)%examples.length:null;
  if(next===null)return;event.preventDefault();setSelected(next);buttons.current[next]?.focus();
 }
 return <section className={`section-shell trade-process ${styles.section}`} id="trade-ins">
  <div className={styles.layout}>
   <div className={styles.copy}>
    <p className="eyebrow">The trade-in desk</p>
    <h2>Trade toward<br/><em>your next card.</em></h2>
    <p className={`home-trade-description ${styles.description}`}>Get up to 100% of fair market value in store credit on qualifying graded Pokémon cards. See your offer before you decide whether to ship.</p>
    <button className="button" type="button" onClick={onRequestQuote}>Request a trade quote <ArrowRight size={16}/></button>
    <p className={styles.process}>Upload photos → Review your offer → Ship if you accept.</p>
   </div>
   <div className={styles.visual}>
    <div className={styles.grid} role="radiogroup" aria-label="Select a trade example" aria-describedby="trade-example-note">
     {examples.map((example,index)=><button key={example.image} ref={el=>{buttons.current[index]=el;}} className={styles.card} type="button" role="radio" aria-checked={selected===index} aria-label={`${example.name}, ${example.set}, ${example.grade}`} tabIndex={selected===index?0:-1} onMouseEnter={()=>setSelected(index)} onFocus={()=>setSelected(index)} onClick={()=>setSelected(index)} onKeyDown={event=>navigate(event,index)}>
      <GradedCardImage image={`/cards/trade-examples/${example.image}.webp`} name={example.name} grade={example.grade} grader="PSA"/>
     </button>)}
    </div>
    <div className={styles.pricePanel} aria-live="polite" aria-atomic="true">
     <header><h3>{card.name}</h3><p>{card.set} · {card.grade}</p></header>
     <dl><div><dt>At 85% credit</dt><dd>{money(card.value*.85)}</dd></div><div><dt className={styles.brandLabel} aria-label="With Slab Supply"><Logo/></dt><dd>{money(card.value)}</dd></div></dl>
     <p className={styles.exampleNote} id="trade-example-note">Illustrative example. Actual offers depend on eligibility and inspection.</p>
    </div>
   </div>
  </div>
 </section>;
}
