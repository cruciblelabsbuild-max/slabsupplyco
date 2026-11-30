'use client';
import {useEffect,useState} from 'react';
import styles from './PurchaseLimitNotice.module.css';
export default function PurchaseLimitNotice({opened}:{opened:boolean}){
 const [cap,setCap]=useState<number|null>(null);
 useEffect(()=>{if(!opened)return;const controller=new AbortController();void fetch('/api/purchase-limits',{cache:'no-store',signal:controller.signal}).then(async response=>{if(!response.ok)throw Error();const data=await response.json() as {dealCards:number};setCap(data.dealCards);}).catch(()=>{if(!controller.signal.aborted)setCap(null);});return()=>controller.abort();},[opened]);
 return <details className={styles.notice}><summary>Member purchase limits</summary><p>One copy of each listing per rolling 30 days. One grail per member per monthly drop.{cap!==null?` Up to ${cap} member-deal ${cap===1?'card':'cards'} per rolling 30 days. Sets count as their number of physical cards.`:' Limits are checked before payment.'}</p></details>;
}
