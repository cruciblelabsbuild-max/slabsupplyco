"use client";
import PriceCheckSettings,{type PriceReview} from "./PriceCheckSettings";
import {useRef,useState} from "react";
import {calculateCardPrice,fullCostInput,type PricingRecord} from "../../lib/card-pricing";
import {dollars} from "../../lib/catalog";
import styles from "./PricingEditor.module.css";
type Card={slug:string;name:string;grade:string;image:string;saleChannel?:"member-deal"|"grail"};
type Draft={saved:PricingRecord;retail:string;discount:string;fullCost:string;message:string};
function priceOf(draft:Draft){
 try{if(draft.retail===""||draft.discount==="")return;return calculateCardPrice(Number(draft.retail)*100,Math.round(Number(draft.discount)*100));}catch{return;}
}
function validCost(draft:Draft){try{fullCostInput(draft.fullCost);return true;}catch{return false;}}
function changed(draft:Draft){return (validCost(draft)?fullCostInput(draft.fullCost):NaN)!==(draft.saved.fullCostCents??null)|| Number(draft.retail)*100!==draft.saved.retailCents||Math.round(Number(draft.discount)*100)!==draft.saved.discountBps;}
export default function PricingEditor({cards,initialRecords,priceReviews}:{cards:Card[];initialRecords:PricingRecord[];priceReviews:PriceReview[]}){
 const [search,setSearch]=useState("");
 const [drafts,setDrafts]=useState<Record<string,Draft>>(()=>Object.fromEntries(initialRecords.map(saved=>[saved.slug,{saved,retail:String(saved.retailCents/100),discount:String(saved.discountBps/100),fullCost:saved.fullCostCents==null?"":String(saved.fullCostCents/100),message:""}])));
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const saving=useRef(false);
 const dirty=cards.filter(card=>changed(drafts[card.slug]));
 const invalid=dirty.some(card=>!priceOf(drafts[card.slug])||!validCost(drafts[card.slug]));
 function edit(slug:string,field:"retail"|"discount"|"fullCost",value:string){setDrafts(current=>({...current,[slug]:{...current[slug],[field]:value,message:""}}));setMessage("");}
 async function saveAll(){
  if(saving.current||!dirty.length||invalid)return;
  saving.current=true;setBusy(true);setMessage("");
  const updates=dirty.map(card=>({slug:card.slug,...drafts[card.slug]}));
  const results=await Promise.allSettled(updates.map(async draft=>{
   const response=await fetch("/api/admin/pricing",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({slug:draft.slug,retail:draft.retail,discount:draft.discount,fullCost:draft.fullCost,revision:draft.saved.revision})});
   const data=await response.json() as {record?:PricingRecord;message?:string};
   if(!response.ok||!data.record)throw Error(data.message||"Save failed. Try again.");
   return data.record;
  }));
  setDrafts(current=>{
   const next={...current};
   results.forEach((result,index)=>{
    const slug=updates[index].slug;
    if(result.status==="fulfilled"){
     const saved=result.value;next[slug]={saved,retail:String(saved.retailCents/100),discount:String(saved.discountBps/100),fullCost:saved.fullCostCents==null?"":String(saved.fullCostCents/100),message:"Saved"};
    }else next[slug]={...current[slug],message:result.reason instanceof Error?result.reason.message:"Save failed. Try again."};
   });
   return next;
  });
  const saved=results.filter(result=>result.status==="fulfilled").length,failed=updates.length-saved;
  setMessage(failed?`${saved} saved. ${failed} ${failed===1?"update needs":"updates need"} attention. Your unsaved edits are kept below.`:`${saved} ${saved===1?"update":"updates"} saved.`);
  saving.current=false;setBusy(false);
 }
 return <section className={styles.editor}><p>Set retail, discount and full cost per copy. Full cost is private and includes what you paid plus any acquisition costs you add. Blank costs stay unknown. Member prices and savings round down to whole dollars. Save applies to every copy of that card on the storefront, in bags, and at new checkout.</p><div className={styles.toolbar}><label className={styles.search}>Find a card<input type="search" placeholder="Card name or grade" value={search} onChange={e=>setSearch(e.target.value)}/></label><div className={styles.saveAll}><button type="button" disabled={busy||!dirty.length||invalid} onClick={()=>void saveAll()}>{busy?"Saving…":"Save all updates"}</button><span className={styles.status} role="status" aria-live="polite">{message||(invalid?"Check the highlighted prices, discounts and costs before saving.":dirty.length?`${dirty.length} unsaved ${dirty.length===1?"update":"updates"}${search?" · includes cards outside this search":""}`:"")}</span></div></div><div className={styles.scroll}><table><thead><tr><th>Card</th><th>Retail ($)</th><th>Discount (%)</th><th>Full cost / copy ($)</th><th>Member price</th><th>Savings</th><th>Status</th><th>Extra savings</th></tr></thead><tbody>{cards.map(card=>{
  const draft=drafts[card.slug],price=priceOf(draft),isDirty=changed(draft);
  return <tr key={card.slug} hidden={!`${card.name} ${card.grade}`.toLowerCase().includes(search.toLowerCase())}><td><div className={styles.card}><img src={card.image} alt="" width={36} height={50}/><div><strong>{card.name}</strong><small>{card.grade}{card.saleChannel==='grail'?' · Grail drop':''} · <a href={`/shop/${card.slug}`} target="_blank" rel="noreferrer">View card</a></small></div></div></td><td><input aria-label={`Retail price for ${card.name}`} aria-invalid={!price} type="number" min="1" max="1000000" step="1" required value={draft.retail} disabled={busy} onChange={e=>edit(card.slug,"retail",e.target.value)}/></td><td><input aria-label={`Discount for ${card.name}`} aria-invalid={!price} type="number" min="0" max="99" step="0.01" required value={draft.discount} disabled={busy} onChange={e=>edit(card.slug,"discount",e.target.value)}/></td><td><input aria-label={`Full cost per copy for ${card.name}`} aria-invalid={!validCost(draft)} type="number" min="0" max="1000000" step="0.01" placeholder="Not recorded" value={draft.fullCost} disabled={busy} onChange={e=>edit(card.slug,"fullCost",e.target.value)}/></td><td className={styles.member}>{price?dollars(price.member):"—"}</td><td>{price?dollars(Math.floor(price.retail-price.member)):"—"}</td><td><span className={styles.status}>{draft.message||(!price?"Check the price and discount.":isDirty?"Unsaved":"")}</span></td><td>{card.saleChannel!=="grail"&&<PriceCheckSettings slug={card.slug} review={priceReviews.find(r=>r.slug===card.slug)}/>}</td></tr>;
 })}</tbody></table></div></section>;
}
