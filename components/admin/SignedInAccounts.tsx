"use client";
import {useState} from "react";
import type {SignedInAccountsReport} from "../../lib/signed-in-accounts-core";
import base from "./AnalyticsDashboard.module.css";
import styles from "./SignedInAccounts.module.css";
const time=(value:string|null)=>value?new Date(value).toLocaleString("en-US",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",timeZone:"America/New_York"}):"Not recorded";
export default function SignedInAccounts({data}:{data:SignedInAccountsReport|null}){
 const [query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[all,setAll]=useState(false);
 if(!data)return <section className={base.panel}><h2>Signed-in accounts</h2><p className={base.empty}>Account reporting could not load. Refresh to retry.</p></section>;
 const needle=query.trim().toLocaleLowerCase(),matches=data.accounts.filter(account=>(!needle||`${account.name} ${account.email||""}`.toLocaleLowerCase().includes(needle))&&(filter==="all"||filter==="checkout"&&account.membershipCheckout||filter==="paid"&&!!account.firstPaidAt)),visible=all?matches:matches.slice(0,20);
 return <section className={`${base.panel} ${styles.panel}`}>
  <div className={base.panelHeading}><div><h2>Signed-in accounts</h2><p>Who signed in and how far their linked membership journey reached.</p></div><span className={styles.private}>Admin only</span></div>
  <dl className={styles.totals}><div><dt>Unique accounts</dt><dd>{data.accounts.length}</dd></div><div><dt>Membership checkout reached</dt><dd>{data.accounts.filter(account=>account.membershipCheckout).length}</dd></div><div><dt>First paid membership recorded</dt><dd>{data.accounts.filter(account=>account.firstPaidAt).length}</dd></div></dl>
  <div className={styles.filters}><label>Find an account<input type="search" value={query} onChange={event=>{setQuery(event.target.value);setAll(false);}} placeholder="Search name or email" autoComplete="off"/></label><label>Membership step<select value={filter} onChange={event=>{setFilter(event.target.value);setAll(false);}}><option value="all">All signed-in accounts</option><option value="checkout">Membership checkout</option><option value="paid">First paid membership</option></select></label></div>
  {data.identityUnavailable&&<p className={base.error} role="status">Some account details could not load. Refresh to retry.</p>}
  {data.truncated&&<p className={base.footnote}>This is a limited account list. Narrow the date range to see the remaining accounts.</p>}
  <p className={styles.result} aria-live="polite">{matches.length} {matches.length===1?"account":"accounts"}{needle||filter!=="all"?" matching these filters":" in the selected period"}</p>
  {visible.length?<div className={base.tableScroll}><table className={styles.table}><thead><tr><th>Account</th><th>Last sign-in · ET</th><th>Latest activity · ET</th><th>Furthest membership step</th><th>Source</th></tr></thead><tbody>{visible.map(account=><tr key={account.id}><td><strong>{account.name}</strong><span className={styles.secondary}>{account.email||"Verified email unavailable"}</span></td><td>{time(account.lastSignInAt)}</td><td>{time(account.lastActiveAt)}</td><td><span className={account.firstPaidAt?styles.paid:styles.stage}>{account.stage}</span></td><td><span>{account.sourceLabel}</span>{account.sourceDetail&&<span className={styles.secondary}>{account.sourceDetail}</span>}{!account.journeyLinked&&<span className={styles.secondary}>Earlier page activity cannot be linked reliably.</span>}</td></tr>)}</tbody></table></div>:<p className={base.empty}>{data.accounts.length?"No accounts match these filters.":"No signed-in accounts recorded for these dates."}</p>}
  {matches.length>20&&<button type="button" className={base.textButton} onClick={()=>setAll(!all)}>{all?"Show latest 20":"Show all matching accounts"}</button>}
  <p className={base.footnote}>Unique accounts, not visits. Includes authenticated activity and latest sign-ins in the selected UTC dates; this is not a full sign-in history. Membership steps and sources appear only when reliably linked. Internal and QA accounts are excluded. These account details are private to admins.</p>
  {data.trackingStartedAt&&<p className={base.footnote}>Account-to-visit linking began {time(data.trackingStartedAt)} ET. Older sign-ins can appear without a linked journey.</p>}
 </section>;
}
