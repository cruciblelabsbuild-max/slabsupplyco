'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useEffect,useState} from 'react';
import {AdminExit} from '../trades/AdminLogin';
import {adminSections,type AdminCounts} from '../../lib/admin-actions';
import styles from './AdminNav.module.css';
export default function AdminNav(){
 const path=usePathname(),[counts,setCounts]=useState<AdminCounts>({}),[unavailable,setUnavailable]=useState(false);
 useEffect(()=>{let stopped=false,busy=false;async function load(fresh=false){if(busy||document.visibilityState==='hidden')return;busy=true;try{const response=await fetch('/api/admin/counts'+(fresh?'?fresh=1':''),{cache:'no-store'});if(!response.ok)throw Error();const data=await response.json() as {counts:AdminCounts};if(!stopped){setCounts(data.counts);setUnavailable(false);}}catch{if(!stopped)setUnavailable(true);}finally{busy=false;}}
 void load();const timer=setInterval(()=>void load(),30000),changed=()=>void load(true),visible=()=>{if(document.visibilityState==='visible')void load();};window.addEventListener('ssc-admin-updated',changed);document.addEventListener('visibilitychange',visible);return()=>{stopped=true;clearInterval(timer);window.removeEventListener('ssc-admin-updated',changed);document.removeEventListener('visibilitychange',visible);};},[path]);
 return <nav className={styles.nav} aria-label="Admin sections"><AdminSectionLinks counts={counts} path={path}/><Link href="/account">Member home</Link><AdminExit/>{unavailable&&<span className={styles.notice} role="status">Action counts unavailable</span>}</nav>;
}

export function AdminSectionLinks({counts,path}:{counts:AdminCounts;path:string}){return <>{adminSections.map(section=>{const count=counts[section.id];return <Link key={section.id} href={section.href} aria-current={path===section.href?'page':undefined}>{section.label}{typeof count==='number'&&count>0?<span className={styles.badge} aria-label={`${count} ${count===1?'item needs':'items need'} action`}>{count}</span>:count===null?<span className={styles.unavailable} title="Action count unavailable" aria-label="Action count unavailable">!</span>:null}</Link>;})}</>;}
