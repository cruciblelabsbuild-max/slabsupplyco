'use client';
import {useState} from 'react';
import type {AdminMember} from '../../lib/admin-members';
import styles from './MemberDirectory.module.css';
type Page={members:AdminMember[];nextCursor:string|null};
const date=(value:number|null)=>value?new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'America/New_York'}).format(new Date(value*1000)):'—';
const status=(m:AdminMember)=>m.status==='active'?(m.renewsAt?'Active':'Ending'):({canceled:'Ended',past_due:'Payment overdue',unpaid:'Unpaid',paused:'Paused',incomplete:'Payment pending',incomplete_expired:'Expired',trialing:'Trial'}[m.status]||m.status);
export default function MemberDirectory({initial,initialError}:{initial:Page;initialError:string}){
 const [data,setData]=useState(initial),[error,setError]=useState(initialError),[busy,setBusy]=useState(false),[query,setQuery]=useState('');
 async function load(more=false){setBusy(true);setError('');try{const response=await fetch('/api/admin/members'+(more&&data.nextCursor?'?cursor='+encodeURIComponent(data.nextCursor):''),{cache:'no-store'});const page=await response.json() as Page&{message?:string};if(!response.ok)throw Error(page.message||'Members could not load.');setData(current=>({members:more?[...current.members,...page.members].filter((m,i,all)=>all.findIndex(v=>v.id===m.id)===i):page.members,nextCursor:page.nextCursor}));}catch(e){setError(e instanceof Error?e.message:'Members could not load.');}finally{setBusy(false);}}
 const members=data.members.filter(m=>`${m.name} ${m.email}`.toLowerCase().includes(query.trim().toLowerCase()));
 return <section className={styles.directory} aria-label="Members"><div className={styles.toolbar}><label>Find a member<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name or email"/></label><button className="button" onClick={()=>void load()} disabled={busy}>{busy?'Loading…':'Refresh'}</button></div>{error&&<p role="alert">{error}</p>}
 <div className={styles.tableWrap}><table><thead><tr><th>Member</th><th>Email</th><th>Status</th><th>Joined</th><th>Renewal / end</th><th>First membership payment</th></tr></thead><tbody>{members.map(m=><tr key={m.id}><td>{m.name}</td><td><a href={`mailto:${m.email}`}>{m.email||'—'}</a></td><td>{status(m)}</td><td>{date(m.joinedAt)}</td><td>{m.renewsAt?`Renews ${date(m.renewsAt)}`:m.endsAt?`Ends ${date(m.endsAt)}`:'—'}</td><td>{m.initialCents?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(m.initialCents/100):'—'}</td></tr>)}</tbody></table>{!members.length&&!error&&<p className={styles.empty}>{query?'No matching members in this list.':'No paid members yet.'}</p>}</div>
 {data.nextCursor&&<button className={styles.more} disabled={busy} onClick={()=>void load(true)}>Load more members</button>}</section>;
}
