"use client";
import {useRef,useState,type KeyboardEvent} from 'react';
import {ArrowRight,ImagePlus,ClipboardCheck,Package,WalletCards} from 'lucide-react';
import GradedCardImage from './club/GradedCardImage';
import Logo from '../app/Logo';
import styles from './home-trade-section.module.css';

// Editorial trade examples supplied for this section; these are not shop inventory or quotes.
const examples=[
 {name:'Dark Dragonite Holo #5/82',set:'Team Rocket Unlimited',grade:'PSA 8',image:'dark-dragonite',value:280,otherRate:.8},
 {name:'Milotic ex Holo #96/106',set:'EX Emerald',grade:'PSA 7',image:'milotic-ex',value:600,otherRate:.9},
 {name:'Ninetales #199/197',set:'Obsidian Flames',grade:'PSA 9',image:'ninetales',value:29,otherRate:.7},
 {name:'Magikarp #203/193',set:'Paldea Evolved · Unstamped',grade:'PSA 9',image:'magikarp',value:286,otherRate:.85},
];
const steps=[{icon:ImagePlus,label:'Upload photos'},{icon:ClipboardCheck,label:'Review your offer'},{icon:Package,label:'Ship if you accept'},{icon:WalletCards,label:'Receive credit after inspection'}];
const money=(value:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Math.round(value));
export default function HomeTradeSection({onRequestQuote}:{onRequestQuote:()=>void}){
 const [selected,setSelected]=useState(0),buttons=useRef<(HTMLButtonElement|null)[]>([]);
 const card=examples[selected];
 function navigate(event:KeyboardEvent<HTMLButtonElement>,index:number){
  const offset=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:event.key==='ArrowDown'?2:event.key==='ArrowUp'?-2:null;
  const next=event.key==='Home'?0:event.key==='End'?examples.length-1:offset!==null?(index+offset+examples.length)%examples.length:null;
  if(next===null)return;event.preventDefault();setSelected(next);buttons.current[next]?.focus();
 }
 return <section className="section-shell trade-process" id="trade-ins">
  <div className={styles.layout}>
   <div className={styles.copy}>
    <p className="eyebrow">The trade-in desk</p>
    <h2>Trade toward<br/><em>your next card.</em></h2>
    <p className={styles.description}>Get up to <strong>100% of fair market value</strong> in store credit on qualifying graded Pokémon cards. See your offer before you decide whether to ship.</p>
    <button className="button" type="button" onClick={onRequestQuote}>Request a trade quote <ArrowRight size={16}/></button>
    <p className={styles.memberNote}>Trade-ins are a member benefit.</p>
   </div>
   <div className={styles.visual}>
    <div className={styles.grid} role="radiogroup" aria-label="Select a trade example" aria-describedby="trade-example-note">
     {examples.map((example,index)=><button key={example.image} ref={el=>{buttons.current[index]=el;}} className={styles.card} type="button" role="radio" aria-checked={selected===index} aria-label={`${example.name}, ${example.set}, ${example.grade}`} tabIndex={selected===index?0:-1} onMouseEnter={()=>setSelected(index)} onFocus={()=>setSelected(index)} onClick={()=>setSelected(index)} onKeyDown={event=>navigate(event,index)}>
      <GradedCardImage image={`/cards/trade-examples/${example.image}.webp`} name={example.name} grade={example.grade} grader="PSA"/>
     </button>)}
    </div>
    <div className={styles.pricePanel} aria-live="polite" aria-atomic="true">
     <header><h3>{card.name}</h3><p>{card.set} · {card.grade}</p></header>
     <dl><div><dt>With others</dt><dd>{money(card.value*card.otherRate)}</dd></div><div><dt className={styles.brandLabel}>With <Logo/></dt><dd>{money(card.value)}</dd></div></dl>
     <p className={styles.exampleNote} id="trade-example-note">Illustrative store credit: 70–90% elsewhere, up to 100% with Slab Supply. Actual offers depend on eligibility and inspection.</p>
    </div>
   </div>
  </div>
  <ol className={styles.steps} aria-label="How your trade works">{steps.map(({icon:Icon,label})=><li key={label}><Icon size={21} strokeWidth={1.4} aria-hidden="true"/><span>{label}</span></li>)}</ol>
 </section>;
}
