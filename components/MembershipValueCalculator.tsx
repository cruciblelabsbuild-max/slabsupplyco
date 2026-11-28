"use client";

import {annualMembership,membershipPromotionActive} from "../lib/membership-plan";
import {useRef,useState,type CSSProperties,type KeyboardEvent} from "react";
import {membershipValue,membershipValueDefaults} from "../lib/membership-value";
import styles from "./membership-value.module.css";

const money=(cents:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:cents%100?2:0}).format(cents/100);

function adjustRange(event:KeyboardEvent<HTMLInputElement>,value:number,onChange:(value:number)=>void){
 const direction=event.key==="ArrowRight" || event.key==="ArrowUp" ? 1 : event.key==="ArrowLeft" || event.key==="ArrowDown" ? -1 : 0;
 if(direction){event.preventDefault();onChange(Math.min(20000,Math.max(0,Math.round((value+direction*50)*100)/100)));}
}

function DollarAmount({label,value,onChange}:{label:string;value:number;onChange:(value:number)=>void}){
 const [editing,setEditing]=useState(false);
 const [draft,setDraft]=useState("");
 const startingValue=useRef(value);
 const returnFocus=useRef(false);
 return editing ? <input className={styles.amountEntry} type="text" inputMode="decimal" aria-label={label} value={draft} maxLength={12} autoFocus
  onChange={event=>{
   const next=event.target.value;
   setDraft(next);
   const normalized=next.replace(/[$,\s]/g,"");
   if(normalized && /^\d*(\.\d{0,2})?$/.test(normalized) && Number.isFinite(Number(normalized))) onChange(Math.min(20000,Number(normalized)));
  }}
  onBlur={()=>setEditing(false)}
  onKeyDown={event=>{if(event.key==="Enter" || event.key==="Escape"){event.preventDefault();if(event.key==="Escape") onChange(startingValue.current);returnFocus.current=true;setEditing(false);}}}/>
  : <button ref={node=>{if(node && returnFocus.current){node.focus();returnFocus.current=false;}}} className={styles.amount} type="button" aria-label={`Edit ${label.toLowerCase()}: ${money(value*100)}`} title="Enter an exact amount" onClick={()=>{startingValue.current=value;setDraft(String(value));setEditing(true);}}>{money(value*100)}</button>;
}

export default function MembershipValueCalculator(){
 const [annualSpend,setAnnualSpend]=useState(membershipValueDefaults.annualSpend);
 const [annualTrades,setAnnualTrades]=useState(membershipValueDefaults.annualTrades);
 const value=membershipValue({...membershipValueDefaults,annualSpend,annualTrades});
 const trailWidth=(amount:number)=>`${Math.max(0,Math.min(100,amount/value.totalBenefit*100))}%`;
 const sliderStyle=(amount:number)=>({"--range-progress":`${amount/20000*100}%`} as CSSProperties);
 const {purchaseDiscount,traditionalTradePercent,memberTradePercent}=membershipValueDefaults;
 return <section className={`membership-value-section ${styles.section}`} id="membership-value" aria-labelledby="membership-value-title">
  <div className="section-shell">
   <div className="value-heading"><p className="eyebrow">The membership math</p><h2 id="membership-value-title">See how the<br/><em>savings add up.</em></h2></div>
   <div className={styles.calculator}>
    <div className={styles.inputs}>
     <div className={styles.range}>
      <div className={styles.rangeHeading}><label htmlFor="annual-spend">Annual card spending</label><DollarAmount label="Annual card spending amount" value={annualSpend} onChange={setAnnualSpend}/></div>
      <input id="annual-spend" style={sliderStyle(annualSpend)} type="range" min="0" max="20000" step="0.01" value={annualSpend} onKeyDown={event=>adjustRange(event,annualSpend,setAnnualSpend)} aria-valuetext={money(annualSpend*100)} onChange={event=>setAnnualSpend(Math.round(Number(event.target.value)/50)*50)}/>
     </div>
     <div className={styles.range}>
      <div className={styles.rangeHeading}><label htmlFor="annual-trades">Annual trade-in value</label><DollarAmount label="Annual trade-in amount" value={annualTrades} onChange={setAnnualTrades}/></div>
      <input id="annual-trades" style={sliderStyle(annualTrades)} type="range" min="0" max="20000" step="0.01" value={annualTrades} onKeyDown={event=>adjustRange(event,annualTrades,setAnnualTrades)} aria-valuetext={money(annualTrades*100)} onChange={event=>setAnnualTrades(Math.round(Number(event.target.value)/50)*50)}/>
     </div>
    </div>
    <div className={styles.result} aria-live="polite" aria-atomic="true">
     <strong className={`${styles.benefit} ${money(value.netBenefit).length>7?styles.longAmount:""}`}>{money(value.netBenefit)}</strong>
     <p className={styles.afterFee}>{membershipPromotionActive()?"First year, after membership":"After membership"}</p>
     <dl className={styles.breakdown}>
      <div className={styles.trailRow}><dt>Buy for less</dt><dd>+{money(value.purchaseSavings)}</dd><dd className={styles.trail} aria-hidden="true"><span style={{width:trailWidth(value.purchaseSavings)}}/></dd></div>
      <div className={styles.trailRow}><dt>Trade for more</dt><dd>+{money(value.additionalCredit)}</dd><dd className={styles.trail} aria-hidden="true"><span style={{width:trailWidth(value.additionalCredit)}}/></dd></div>
      <div className={styles.trailRow}><dt>Member benefits</dt><dd>+{money(value.memberBenefits)}</dd><dd className={styles.trail} aria-hidden="true"><span style={{width:trailWidth(value.memberBenefits)}}/></dd></div>
      <div><dt>Membership</dt><dd>{membershipPromotionActive()&&<s className={styles.regularFee}>−{annualMembership.regularDisplay}</s>}−{money(value.membershipFee)}</dd></div>
     </dl>
    </div>
   </div>
   <p className={styles.disclosure}>Illustrative comparison using {purchaseDiscount}% purchase savings, qualifying trade-ins at {memberTradePercent}% of market value versus an assumed {traditionalTradePercent}% elsewhere, and a $40 Collect-A-Con general-admission ticket. Actual prices and offers vary. Trade credit is not cash.</p>
  </div>
 </section>;
}
