"use client";
import {useEffect,useState,type FormEvent} from "react";
import type {AdminOrder} from "../../lib/admin-orders";
import {canRetryOrderShipping,orderFlow} from "../../lib/admin-order-flow";
import styles from "./OrderDesk.module.css";
type OrderReply={order?:AdminOrder;message?:string};
type ListReply={orders?:AdminOrder[];nextCursor?:string|null;message?:string};
const money=(cents:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(cents/100);
const date=(seconds:number)=>new Date(seconds*1000).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});
const groups=[["all","All orders"],["ready","To fulfill"],["attention","Needs attention"],["transit","In transit"],["completed","Completed"]] as const;
const safeTracking=(url?:string)=>{try{return url&&new URL(url).protocol==="https:"?url:undefined;}catch{return undefined;}};
export default function OrderDesk({initial,initialError=""}:{initial:{orders:AdminOrder[];nextCursor:string|null};initialError?:string}){
 const [orders,setOrders]=useState<AdminOrder[]>(initial.orders),[cursor,setCursor]=useState<string|null>(initial.nextCursor),[selected,setSelected]=useState<string|null>(null),[filter,setFilter]=useState("all"),[search,setSearch]=useState(""),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(initialError);
 const [notice,setNotice]=useState("");const order=orders.find(o=>o.id===selected);
 const load=async(cursor?:string)=>{setLoading(true);setError("");try{const r=await fetch(`/api/admin/orders${cursor?`?cursor=${encodeURIComponent(cursor)}`:""}`,{cache:"no-store"});const data=await r.json() as ListReply;if(!r.ok||!data.orders)throw Error(data.message||"Orders could not load.");const incoming=data.orders;setOrders(previous=>cursor?[...previous,...incoming.filter(o=>!previous.some(p=>p.id===o.id))]:incoming);setCursor(data.nextCursor||null);}catch(e){setError(e instanceof Error?e.message:"Orders could not load.");}finally{setLoading(false);}};
 useEffect(()=>{
  if(!order?.shipping?.approved||!["pending","preparing","creating","provider_created"].includes(order.shipping.status))return;
  const id=order.id,controller=new AbortController();
  const timer=setInterval(()=>{void fetch(`/api/admin/orders?id=${encodeURIComponent(id)}`,{cache:"no-store",signal:controller.signal}).then(async r=>{if(!r.ok)return;const data=await r.json() as OrderReply;if(data.order){const updated=data.order;setOrders(previous=>previous.map(o=>o.id===id?updated:o));}}).catch(()=>{/* Manual refresh remains available. */});},5000);
  return()=>{clearInterval(timer);controller.abort();};
 },[order?.id,order?.shipping?.approved,order?.shipping?.status]);
 async function refreshOrder(){if(!order)return;setBusy(true);setError("");try{const r=await fetch(`/api/admin/orders?id=${encodeURIComponent(order.id)}`,{cache:"no-store"}),data=await r.json() as OrderReply;if(!r.ok||!data.order)throw Error(data.message);const updated=data.order;window.dispatchEvent(new Event("ssc-admin-updated"));setOrders(previous=>previous.map(o=>o.id===updated.id?updated:o));}catch{setError("Order details could not refresh.");}finally{setBusy(false);}}
 async function act(action:"approve"|"retry"|"pack"|"handoff"|"address"|"refund-credit",address?:Record<string,string>){
  if(!order||busy)return;setBusy(true);setError("");setNotice("");
  try{const r=await fetch("/api/admin/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:order.id,action,...(action==="refund-credit"?{confirm:true}:{}),...(address?{address}:{})})}),data=await r.json() as OrderReply;if(!r.ok||!data.order)throw Error(data.message||"Order could not update.");const updated=data.order;window.dispatchEvent(new Event("ssc-admin-updated"));setOrders(previous=>previous.map(o=>o.id===updated.id?updated:o));setNotice(action==="refund-credit"?"Store credit returned. Inventory remains unchanged.":action==="address"?"Delivery address updated.":action==="approve"?"Shipping approved. The label will appear here after creation.":action==="retry"?"Shipping queued for another check.":action==="pack"?"Packing confirmed.":"Carrier handoff recorded.");}catch(e){setError(e instanceof Error?e.message:"Order could not update.");}finally{setBusy(false);}
 }
 function correctAddress(event:FormEvent<HTMLFormElement>){event.preventDefault();const form=new FormData(event.currentTarget);void act("address",Object.fromEntries(["name","line1","line2","city","region","postalCode"].map(key=>[key,String(form.get(key)||"").trim()])));}
 const visible=orders.filter(o=>{const flow=orderFlow(o.payment,o.shipping,o.progress,o.shippingEligible);return (filter==="all"||flow.group===filter)&&[o.id,o.name,o.email,...o.items.map(i=>i.name)].join(" ").toLowerCase().includes(search.toLowerCase().trim());});
 const flow=order&&orderFlow(order.payment,order.shipping,order.progress,order.shippingEligible);
 const track=safeTracking(order?.shipping?.trackingUrl);
 return <div className={styles.desk}>
  <div className={styles.toolbar}><label>Find an order<input type="search" placeholder="Name, email, card, or order reference" value={search} onChange={e=>setSearch(e.target.value)}/></label><button className="button button-outline button-small" disabled={loading||busy} onClick={()=>void load()}>Refresh orders</button></div>
  <div className={styles.filters} aria-label="Order filters">{groups.map(([id,label])=><button key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}<span>{orders.filter(o=>id==="all"||orderFlow(o.payment,o.shipping,o.progress,o.shippingEligible).group===id).length}</span></button>)}</div>
  {error&&<p role="alert" className={styles.error}>{error}</p>}{notice&&<p role="status" className={styles.notice}>{notice}</p>}
  <div className={`${styles.layout} ${order?styles.withDetail:""}`}>
   <section className={styles.queue} aria-label="Orders" aria-busy={loading}>
    {!visible.length&&<p className={styles.empty}>{loading?"Loading purchases…":error?"Orders are unavailable. Use Refresh orders to try again.":orders.length?"No orders match this view.":"No card purchases yet. Paid card orders appear here automatically."}</p>}
    {visible.map(o=>{const state=orderFlow(o.payment,o.shipping,o.progress,o.shippingEligible);return <button className={styles.row} key={o.id} aria-pressed={selected===o.id} onClick={()=>{setSelected(o.id);setNotice("");setError("");}}><div><strong>{o.name}</strong><span>{date(o.created)} · {o.id.slice(-12).toUpperCase()}</span><p>{o.items.length?o.items.map(i=>i.name).join(" · "):"Order details need review"}</p></div><div className={styles.rowStatus}><strong>{money(o.totalCents)}</strong><span>{state.label}</span><small>{state.next}</small></div></button>;})}
    {cursor&&<button className={styles.loadMore} disabled={loading} onClick={()=>void load(cursor)}>{loading?"Loading…":"Load older orders"}</button>}
   </section>
   {order&&flow&&<section className={styles.detail} aria-label="Order details" aria-busy={busy}>
    <header><div><p className={styles.eyebrow}>Order {order.id.slice(-12).toUpperCase()}</p><h2>{order.name}</h2><p>{date(order.created)}{order.email&&<> · <a href={`mailto:${order.email}`}>{order.email}</a></>}</p></div><button className={styles.close} aria-label="Close order details" onClick={()=>setSelected(null)}>×</button></header>
    <div className={styles.status}><strong>{flow.label}</strong><p>{flow.next}</p>{order.shipping?.environment==="sandbox"&&<small>Test shipment · no real delivery</small>}</div>
    {order.reviewError&&<p className={styles.error}>{order.reviewError}</p>}
    <div className={styles.items}>{order.items.map((item,i)=><div key={`${item.slug}-${i}`}><img src={item.image} alt=""/><div><strong>{item.name}</strong><span>{item.grade}</span></div><b>{money(item.cardCents)}</b></div>)}</div>
    <dl className={styles.totals}><div><dt>Payment</dt><dd>{order.payment==="paid"?"Paid":order.payment==="refunded"?"Refunded":order.payment==="partially-refunded"?"Partially refunded":"Needs verification"}</dd></div>{order.membershipCents>0&&<div><dt>Membership included</dt><dd>{money(order.membershipCents)}</dd></div>}{!!order.creditUsedCents&&<div><dt>Store credit used</dt><dd>{money(order.creditUsedCents)}</dd></div>}<div><dt>Total paid</dt><dd>{money(order.totalCents)}</dd></div></dl>
    <div className={styles.address}><h3>Delivery address</h3>{order.address?<address>{order.address.name}<br/>{order.address.line1}{order.address.line2&&<><br/>{order.address.line2}</>}<br/>{order.address.city}, {order.address.region} {order.address.postalCode}<br/>{order.address.country}</address>:<p>No delivery address recorded. Resolve the address before shipping.</p>}{order.payment==="paid"&&order.shippingEligible&&!order.shipping?.creationStarted&&<details className={styles.addressEdit}><summary>Correct delivery address</summary><form key={order.id+JSON.stringify(order.address)} onSubmit={correctAddress}>{[["name","Full name"],["line1","Street address"],["line2","Apartment / suite (optional)"],["city","City"],["region","State (two letters)"],["postalCode","ZIP code"]].map(([key,label])=><label key={key}>{label}<input name={key} defaultValue={order.address?.[key as keyof typeof order.address]||""} required={key!=="line2"} maxLength={key==="region"?2:key==="postalCode"?10:159} pattern={key==="region"?"[A-Z]{2}":key==="postalCode"?"[0-9]{5}(-[0-9]{4})?":undefined}/></label>)}<button className="button button-outline" disabled={busy}>Save delivery address</button></form></details>}</div>
    <div className={styles.actions}>{order.id.startsWith("credit_")&&order.payment==="paid"&&<button className="club-text-link" disabled={busy} onClick={()=>{if(window.confirm(`Return ${money(order.creditUsedCents||0)} in store credit for this order? Inventory will not be restocked automatically.`))void act("refund-credit");}}>Refund to store credit</button>}
     {order.payment==="paid"&&order.shippingEligible&&!order.shipping?.approved&&<><p>Check the cards and delivery address, then approve fulfillment. Shippo creates the label in the background.</p><button className="button" disabled={busy||!order.address} onClick={()=>void act("approve")}>Approve shipping & create label</button></>}
     {order.payment==="paid"&&order.shipping?.hasLabel&&<a className="button button-outline" href={`/api/shipping/admin?orderLabel=${order.shipping.id}`}>Download shipping label</a>}
     {track&&<a href={track} target="_blank" rel="noopener noreferrer" className={styles.textLink}>Track shipment ↗</a>}
     {order.payment==="paid"&&order.shipping?.hasLabel&&flow.group==="ready"&&!order.progress.packedAt&&<><p>Confirm every listed card is in the package before marking it packed.</p><button className="button" disabled={busy} onClick={()=>void act("pack")}>Confirm cards packed</button></>}
     {order.payment==="paid"&&order.shipping?.hasLabel&&flow.group==="ready"&&order.progress.packedAt&&!order.progress.handedOffAt&&<button className="button" disabled={busy} onClick={()=>void act("handoff")}>Confirm handed to carrier</button>}
     {order.shipping?.reason&&<p className={styles.error}>{order.shipping.reason}</p>}
     {canRetryOrderShipping(order.shipping)&&order.payment==="paid"&&<button className="button button-outline" disabled={busy} onClick={()=>void act("retry")}>Retry shipping check</button>}
     <button className={styles.textLink} disabled={busy} onClick={()=>void refreshOrder()}>Refresh order status</button>
    </div>
    <details className={styles.records}><summary>Fulfillment record</summary><p>Payment reference: {order.id}</p>{order.shipping&&<p>Shipment: {order.shipping.status.replaceAll("_"," ")}{order.shipping.trackingNumber&&<> · {order.shipping.carrier} {order.shipping.trackingNumber}</>}</p>}{order.progress.packedAt&&<p>Packed: {new Date(order.progress.packedAt).toLocaleString("en-US")}</p>}{order.progress.handedOffAt&&<p>Handed to carrier: {new Date(order.progress.handedOffAt).toLocaleString("en-US")}</p>}</details>
   </section>}
  </div>
 </div>;
}
