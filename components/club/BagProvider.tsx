"use client";
import type {CardOfferQuote} from "../../lib/card-offer-core";
import {cardDiscountPlan} from "../../lib/price-check-core";
import {priceSessionHeaders,priceSession} from "../../lib/price-check-session";
import {reconcileSeenPriceChecks,type PriceCheckOffers} from "../../lib/price-check-core";
import PurchaseLimitNotice from './PurchaseLimitNotice';
import {useUser} from "@clerk/nextjs";
import {useIdentityEnabled} from "./IdentityProvider";
import {bagStorageKey,prepareBag,savedBag,saveBag,type BagStorage} from "../../lib/bag-storage";
import {cardUrl} from "../../lib/card-url";
import {recordUsage} from "../../lib/usage-client";
import MembershipPrice from "../MembershipPrice";
import {defaultCardPrices,type CardPrices} from "../../lib/card-pricing";
import Link from "next/link";
import {annualMembership} from "@/lib/membership-plan";
import {createContext,useCallback,useContext,useEffect,useRef,useState,useSyncExternalStore} from "react";
import {ShoppingBag,X,Check,ArrowRight,Trash2,LockKeyhole} from "lucide-react";
import {usePathname} from "next/navigation";
import {memberSelection,inventoryUnitsFor,type InventoryCard} from "../../lib/member-selection";
import {bagTotals,maxBagCards,normalizeBag} from "../../lib/bag";
import {displayMemberMoney as money} from "../../lib/member-home-metrics";
import type {StockRecord} from "../../lib/inventory";
const eventName="ssc-bag-change";
const memory=new Map<string,string>();
const storage:BagStorage={
 getItem(key){try{return localStorage.getItem(key);}catch{return memory.get(key)??null;}},
 setItem(key,value){memory.set(key,value);try{localStorage.setItem(key,value);}catch{}},
 removeItem(key){memory.delete(key);try{localStorage.removeItem(key);}catch{}},
};
function snapshot(owner:string|null){return storage.getItem(bagStorageKey(owner))||"";}
function subscribe(callback:()=>void){window.addEventListener("storage",callback);window.addEventListener(eventName,callback);return()=>{window.removeEventListener("storage",callback);window.removeEventListener(eventName,callback);};}
function write(owner:string|null,slugs:string[]){saveBag(storage,owner,slugs);window.dispatchEvent(new Event(eventName));}
function read(owner:string|null){return savedBag(storage,owner);}
type BagContextValue={slugs:string[];seed:(slug:string)=>void;add:(slug:string)=>void;remove:(slug:string)=>void;removePurchased:(slugs:string[])=>void;open:()=>void;close:()=>void;stock:StockRecord[];stockReady:boolean;prices:CardPrices;setCardPromotion:(quote:CardOfferQuote|null)=>void;standardPrices:CardPrices;priceChecks:PriceCheckOffers;priceCheckHolds:Record<string,boolean>;holdPriceCheck:(slug:string,held:boolean)=>void;priceCheckEligible:string[];priceCheckExpired:boolean;acknowledgePriceExpiry:()=>void;selection:InventoryCard[];refresh:()=>Promise<PriceCheckOffers|null>};
const BagContext=createContext<BagContextValue|null>(null);
export function useBag(){const context=useContext(BagContext);if(!context)throw new Error("Shopping bag is unavailable.");return context;}
type BagProviderProps={children:React.ReactNode;initialPrices?:CardPrices;initialSelection?:InventoryCard[];initialUserId?:string|null};
export default function BagProvider(props:BagProviderProps){
 return useIdentityEnabled()?<SessionBagProvider {...props}/>:<BagStateProvider {...props} owner={null}/>;
}
function SessionBagProvider(props:BagProviderProps){
 const {user,isLoaded}=useUser();
 return <BagStateProvider {...props} owner={isLoaded?user?.id??null:props.initialUserId??null}/>;
}
function BagStateProvider({children,initialPrices=defaultCardPrices(),initialSelection=memberSelection,owner}:{owner:string|null}&BagProviderProps){
 const getSnapshot=useCallback(()=>snapshot(owner),[owner]);
 const seed=useCallback((slug:string)=>write(owner,[...read(owner),slug]),[owner]);
 const [selection,setSelection]=useState(initialSelection);
 const saved=useSyncExternalStore(subscribe,getSnapshot,()=>"");
 const slugs=(()=>{try{return normalizeBag(JSON.parse(saved||"[]"),selection);}catch{return [];}})();
 const key=slugs.join(",");
 const [opened,setOpened]=useState(false),[message,setMessage]=useState(""),[stock,setStock]=useState<StockRecord[]>([]),[stockReady,setStockReady]=useState(false);
 const [standardPrices,setPrices]=useState(initialPrices),[priceChecks,setPriceChecks]=useState<PriceCheckOffers>({}),[priceCheckEligible,setEligible]=useState<string[]>([]),[priceCheckExpired,setExpired]=useState(false);
 const [cardPromotion,setCardPromotion]=useState<CardOfferQuote|null>(null);
 const [priceCheckHolds,setPriceCheckHolds]=useState<Record<string,boolean>>({});
 const holdPriceCheck=useCallback((slug:string,held:boolean)=>setPriceCheckHolds(current=>({...current,[slug]:held})),[setPriceCheckHolds]);
 // An external account change must close the previous account’s bag immediately.
 // eslint-disable-next-line react-hooks/set-state-in-effect
 useEffect(()=>{prepareBag(storage,owner);window.dispatchEvent(new Event(eventName));setOpened(false);setMessage("");},[owner]);
 const preferPromo=!!cardDiscountPlan(bagTotals(slugs,standardPrices,selection).cards,priceChecks,cardPromotion).promo;
 const prices=preferPromo?standardPrices:{...standardPrices,...Object.fromEntries(Object.entries(priceChecks).filter(([slug,o])=>!priceCheckHolds[slug]&&Math.round((standardPrices[slug]?.member||0)*100)===o.originalCents).map(([slug,o])=>[slug,{retail:o.retailCents/100,member:o.finalCents/100}]))};
 function acknowledgePriceExpiry(){try{const seen=JSON.parse(localStorage.getItem('ssc_seen_price_checks')||'{}');for(const c of selection.filter(c=>slugs.includes(c.slug)))delete seen[c.productSlug];localStorage.setItem('ssc_seen_price_checks',JSON.stringify(seen));}catch{}setExpired(false);}
 const path=usePathname();
 const refresh=useCallback(async()=>{try{const response=await fetch("/api/inventory",{cache:"no-store",headers:priceSessionHeaders()});if(!response.ok)throw Error();const data=await response.json() as {stock:StockRecord[];prices:CardPrices;selection:InventoryCard[];priceChecks:{offers:PriceCheckOffers;eligible:string[]}};setPriceChecks(data.priceChecks.offers);setEligible(data.priceChecks.eligible);try{const previous=JSON.parse(localStorage.getItem('ssc_seen_price_checks')||'{}'),result=reconcileSeenPriceChecks(previous,priceSession(),data.selection.filter(c=>read(owner).includes(c.slug)).map(c=>c.productSlug),data.priceChecks.offers);localStorage.setItem('ssc_seen_price_checks',JSON.stringify(result.seen));setExpired(result.expired);}catch{}setStock(data.stock);setPrices(data.prices);setSelection(data.selection);const current=read(owner),valid=normalizeBag(current,data.selection);if(valid.join(",")!==current.join(","))write(owner,valid);setStockReady(true);return data.priceChecks.offers;}catch{setStockReady(false);return null;}},[owner,setPriceChecks,setEligible,setExpired,setStock,setPrices,setStockReady,setSelection]);
 useEffect(()=>{
  const sync=async(initial=false)=>{if(!initial&&document.visibilityState==="hidden")return;try{await fetch("/api/bag",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({slugs:read(owner)})});}catch{}await refresh();};
  void sync(true);const focus=()=>void sync(),timer=setInterval(focus,30000);window.addEventListener("focus",focus);return()=>{clearInterval(timer);window.removeEventListener("focus",focus);};
 },[key,path,refresh,owner]);
 function add(slug:string){const current=read(owner);if(current.length>=maxBagCards&&!current.includes(slug)){setMessage(`You can check out with up to ${maxBagCards} cards at a time.`);setOpened(true);return;}if(!current.includes(slug))recordUsage("bag_add",selection.find(card=>card.slug===slug)?.productSlug||slug);write(owner,[...current,slug]);setMessage("");setOpened(true);}
 function remove(slug:string){write(owner,read(owner).filter(value=>value!==slug));}
 return <BagContext.Provider value={{slugs,seed,add,remove,removePurchased:values=>write(owner,read(owner).filter(slug=>!values.includes(slug))),open:()=>setOpened(true),close:()=>setOpened(false),stock,stockReady,prices,setCardPromotion,standardPrices,priceChecks,priceCheckHolds,holdPriceCheck,priceCheckEligible,priceCheckExpired,acknowledgePriceExpiry,selection,refresh}}>{children}<BagDrawer opened={opened} onClose={()=>setOpened(false)} message={message}/></BagContext.Provider>;
}
export function BagTrigger({compact=false}:{compact?:boolean}){
 const bag=useBag();return <button className={`bag-trigger${compact?" bag-trigger-compact":""}`} type="button" title={compact?"Shopping bag":undefined} onClick={bag.open} aria-label={`Shopping bag, ${bag.slugs.length} ${bag.slugs.length===1?"card":"cards"}`}><ShoppingBag size={19} strokeWidth={1.5}/><span className="bag-trigger-label">Bag</span>{bag.slugs.length>0&&<b>{bag.slugs.length}</b>}</button>;
}
export function CardBagBadge({slug}:{slug:string}){
 const bag=useBag(),units=inventoryUnitsFor(slug,bag.selection),ids=units.length?units.map(card=>card.slug):[slug];
 const own=ids.some(id=>bag.slugs.includes(id));
 const records=ids.map(id=>bag.stock.find(item=>item.slug===id));
 const sold=records.every(item=>item?.status==="sold");
 const reserved=records.every(item=>item?.status==="sold"||item?.status==="reserved");
 const another=records.some(item=>item?.status==="available"&&item.inAnotherBag);
 const unavailable=records.every(item=>item?.status==="sold"||item?.status==="withdrawn");
 const label=unavailable&&!sold?"Unavailable":sold?"Sold":own?another?"In your bag · Also in another bag":"In your bag":reserved?"In checkout":another?"In another bag":null;
 return label?<span className={`card-bag-badge${own&&!sold?" is-yours":""}`} title={another?"Multiple people can add this card to their bags. Adding it does not reserve it.":undefined}>{sold?<ShoppingBag size={11}/>:own?<Check size={11}/>:reserved?<LockKeyhole size={11}/>:<ShoppingBag size={11}/>} {label}</span>:null;
}
export function AddToBag({slug}:{slug:string}){
 const bag=useBag(),units=inventoryUnitsFor(slug,bag.selection),own=units.filter(card=>bag.slugs.includes(card.slug));
 const next=units.find(card=>!bag.slugs.includes(card.slug)&&!["sold","reserved","withdrawn"].includes(bag.stock.find(item=>item.slug===card.slug)?.status||""));
 const sold=units.length>0&&units.every(card=>bag.stock.some(item=>item.slug===card.slug&&item.status==="sold"));
 const unavailable=units.length>0&&units.every(card=>bag.stock.some(item=>item.slug===card.slug&&["sold","withdrawn"].includes(item.status)));
 const reserved=!next&&!own.length&&!sold&&!unavailable;
 return <div className="card-buy-control"><button className={`button club-wide${own.length&&!next?" bag-added":""}`} type="button" disabled={sold||reserved||unavailable} onClick={()=>next?bag.add(next.slug):bag.open()}>{sold?"Sold":unavailable?"Unavailable":reserved?"In checkout":next?own.length?"Add another":"Add to bag":"View bag"}{own.length&&!next?<Check size={15}/>:<ShoppingBag size={15}/>}</button></div>;
}
export function BagItems(){
 const bag=useBag();const {cards}=bagTotals(bag.slugs,bag.prices,bag.selection);
 return <div className="bag-items">{cards.map(card=>{const stock=bag.stock.find(item=>item.slug===card.slug);return <article className="bag-item" key={card.slug}><img src={card.image} alt={card.name}/><div><Link href={cardUrl(card)} onClick={bag.close}>{card.name}</Link><span>{card.grade}</span><strong>{money(Math.round(card.member*100))}</strong>{stock?.status==="sold"&&<small role="status">This card has sold. Remove it to continue.</small>}{stock?.status==="withdrawn"&&<small role="status">This card is no longer available. Remove it to continue.</small>}{stock?.status==="reserved"&&<small>In checkout</small>}</div><button type="button" onClick={()=>bag.remove(card.slug)} aria-label={`Remove ${card.name} from bag`}><Trash2 size={15}/></button></article>;})}</div>;
}
export function BagSummary({membership=false,standard=false}:{membership?:boolean;standard?:boolean}){
 const bag=useBag(),totals=bagTotals(bag.slugs,standard?bag.standardPrices:bag.prices,bag.selection);
 return <dl className="bag-totals"><div><dt>Retail total</dt><dd><s>{money(totals.retailCents)}</s></dd></div><div className="bag-member-total"><dt>Member total</dt><dd>{money(totals.memberCents)}</dd></div><div className="bag-savings"><dt>Your savings</dt><dd>{money(Object.keys(bag.priceChecks).length?totals.savingsCents:Math.floor(totals.savingsCents/100)*100)}</dd></div>{membership&&<><div><dt>Annual membership</dt><dd><MembershipPrice/></dd></div><div className="bag-total"><dt>Today’s total</dt><dd>{money(totals.memberCents+annualMembership.amountCents)}</dd></div></>}</dl>;
}
function BagDrawer({opened,onClose,message}:{opened:boolean;onClose:()=>void;message:string}){
 const ref=useRef<HTMLDialogElement>(null);const bag=useBag();
 useEffect(()=>{const dialog=ref.current;if(!dialog)return;if(opened&&!dialog.open)dialog.showModal();if(!opened&&dialog.open)dialog.close();},[opened]);
 return <dialog ref={ref} className="shopping-bag-dialog" aria-labelledby="bag-title" onCancel={onClose} onClick={event=>{if(event.target===event.currentTarget){const r=event.currentTarget.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)onClose();}}}><header><div><p className="eyebrow">Your selection</p><h2 id="bag-title">Shopping bag <span>{bag.slugs.length}</span></h2></div><button type="button" aria-label="Close shopping bag" onClick={onClose}><X size={21}/></button></header>{message&&<p className="bag-message" role="status">{message}</p>}{bag.slugs.length?<><div className="bag-scroll"><BagItems/></div><footer><PriceCheckExpiry/><BagSummary/><PurchaseLimitNotice opened={opened}/><p>Adding a card to your bag or starting checkout does not reserve it. Availability is confirmed when payment completes.</p><Link className="button club-wide" href="/checkout?bag=1" onClick={onClose}>Checkout<ArrowRight size={16}/></Link><button className="bag-keep-browsing" type="button" onClick={onClose}>Keep browsing</button></footer></>:<div className="bag-empty"><ShoppingBag size={36} strokeWidth={1}/><h3>Room for your next find.</h3><Link className="button" href="/shop" onClick={onClose}>Browse member deals<ArrowRight size={15}/></Link></div>}</dialog>;
}

export function PriceCheckExpiry(){const bag=useBag();return bag.priceCheckExpired?<div className="bag-message" role="status"><p>Your price check offer expired</p><button type="button" className="club-text-link" onClick={bag.acknowledgePriceExpiry}>Continue with current prices</button></div>:null;}
