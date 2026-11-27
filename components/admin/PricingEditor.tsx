"use client";
import {useState,type FormEvent} from "react";
import {calculateCardPrice,type PricingRecord} from "../../lib/card-pricing";
import {dollars} from "../../lib/catalog";
import styles from "./PricingEditor.module.css";
type Card={slug:string;name:string;grade:string;image:string};
export default function PricingEditor({cards,initialRecords}:{cards:Card[];initialRecords:PricingRecord[]}){
 const [search,setSearch]=useState("");
 return <section className={styles.editor}><p>Set retail and discount for each card. Member prices and savings round down to whole dollars. Save applies to every copy of that card on the storefront, in bags, and at new checkout.</p><label className={styles.search}>Find a card<input type="search" placeholder="Card name or grade" value={search} onChange={e=>setSearch(e.target.value)}/></label><div className={styles.scroll}><table><thead><tr><th>Card</th><th>Retail ($)</th><th>Discount (%)</th><th>Member price</th><th>Savings</th><th>Save</th></tr></thead><tbody>{cards.map(card=><PricingRow key={card.slug} visible={`${card.name} ${card.grade}`.toLowerCase().includes(search.toLowerCase())} card={card} initial={initialRecords.find(r=>r.slug===card.slug)!}/>)}</tbody></table></div></section>;
}
function PricingRow({card,initial,visible}:{card:Card;initial:PricingRecord;visible:boolean}){
 const [saved,setSaved]=useState(initial),[retail,setRetail]=useState(String(initial.retailCents/100)),[discount,setDiscount]=useState(String(initial.discountBps/100)),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const dirty=Number(retail)*100!==saved.retailCents||Math.round(Number(discount)*100)!==saved.discountBps;
 let price:ReturnType<typeof calculateCardPrice>|undefined;try{if(retail===""||discount==="")throw Error();price=calculateCardPrice(Number(retail)*100,Math.round(Number(discount)*100));}catch{/* Invalid drafts never leave the editor. */}
 async function save(e:FormEvent){e.preventDefault();if(busy||!dirty||!price)return;setBusy(true);setMessage("");try{
  const response=await fetch("/api/admin/pricing",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({slug:card.slug,retail,discount,revision:saved.revision})});
  const data=await response.json() as {record?:PricingRecord;message?:string};if(!response.ok||!data.record)throw Error(data.message||"Save failed.");
  setSaved(data.record);setRetail(String(data.record.retailCents/100));setDiscount(String(data.record.discountBps/100));setMessage("Saved");
 }catch(error){setMessage(error instanceof Error?error.message:"Save failed. Try again.");}finally{setBusy(false);}}
 const form=`price-${card.slug}`;
 return <tr hidden={!visible}><td><div className={styles.card}><img src={card.image} alt="" width={36} height={50}/><div><strong>{card.name}</strong><small>{card.grade} · <a href={`/shop/${card.slug}`} target="_blank" rel="noreferrer">View card</a></small></div></div></td><td><input form={form} aria-label={`Retail price for ${card.name}`} type="number" min="1" max="1000000" step="1" required value={retail} disabled={busy} onChange={e=>{setRetail(e.target.value);setMessage("");}}/></td><td><input form={form} aria-label={`Discount for ${card.name}`} type="number" min="0" max="99" step="0.01" required value={discount} disabled={busy} onChange={e=>{setDiscount(e.target.value);setMessage("");}}/></td><td className={styles.member}>{price?dollars(price.member):"—"}</td><td>{price?dollars(Math.floor(price.retail-price.member)):"—"}</td><td><form id={form} onSubmit={save}><button type="submit" disabled={busy||!dirty||!price}>{busy?"Saving…":"Save"}</button></form><span className={styles.status} role="status">{message||(!price?"Check the price and discount.":dirty?"Unsaved":"")}</span></td></tr>;
}
