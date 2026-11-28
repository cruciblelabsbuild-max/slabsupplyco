"use client";
import {useEffect,useState,type FormEvent} from 'react';
import {ArrowUpRight,Download,Ticket} from 'lucide-react';
import type {MemberTicket} from '../../lib/tickets/store';
import type {ticketEvents} from '../../lib/tickets/events';
import styles from './tickets.module.css';
type TicketView={tickets:MemberTicket[];events:typeof ticketEvents;periodStart:number|null;active:boolean};
export default function TicketBenefit(){
 const [data,setData]=useState<TicketView|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[eventId,setEvent]=useState('');
 useEffect(()=>{let stopped=false;async function load(){try{const r=await fetch('/api/account/tickets',{cache:'no-store'});if(!r.ok)throw Error();const next=await r.json() as TicketView;if(!stopped)setData(next);}catch{if(!stopped)setError('Ticket requests could not load. Refresh to try again.');}}void load();return()=>{stopped=true;};},[]);
 async function request(e:FormEvent){e.preventDefault();if(!eventId||busy)return;setBusy(true);setError('');try{const r=await fetch('/api/account/tickets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({eventId})}),reply=await r.json() as {ticket?:MemberTicket;message?:string};if(!r.ok||!reply.ticket)throw Error(reply.message||'Your request could not be saved.');const ticket=reply.ticket;setData(current=>current?{...current,tickets:[ticket,...current.tickets.filter(t=>t.id!==ticket.id)]}:current);}catch(e){setError(e instanceof Error?e.message:'Please try again.');}finally{setBusy(false);}}
 const current=data?.tickets.find(t=>t.periodStart===data.periodStart)||(!data?.active?data?.tickets.find(t=>!t.deliveredAt):undefined),past=data?.tickets.filter(t=>t.id!==current?.id&&t.deliveredAt)||[];
 return <section className={styles.benefit} aria-labelledby="collectacon-heading"><div><Ticket size={22} strokeWidth={1.3}/><h2 id="collectacon-heading">Your Collect-A-Con ticket</h2><p>One general-admission ticket each membership year. Issued to the membership holder only.</p></div><div className={styles.content} aria-busy={busy}>
 {!data&&!error&&<p>Loading your ticket benefit…</p>}
 {current?<><strong>{current.eventLabel}</strong><p>Issued to {current.holderName}.</p>{current.deliveredAt?<><a className="button" href={`/api/account/tickets/${current.id}`}>Download ticket<Download size={15}/></a><p className={styles.note}>Your ticket is delivered. This membership year’s ticket benefit has been used.</p></>:<p role="status">Request received. Your ticket will be emailed to you within two business days and available to download here.</p>}</>:data?.active?<form onSubmit={request}><label htmlFor="ticket-event">Choose your 2027 event</label><select id="ticket-event" required value={eventId} onChange={e=>setEvent(e.target.value)}><option value="" disabled>Select an event</option>{data.events.map(event=><option key={event.id} value={event.id}>{event.label}</option>)}</select><p>Your ticket will be emailed to you within two business days and available to download here.</p><button className="button" disabled={busy||!eventId}>{busy?'Requesting…':'Request my ticket'}<ArrowUpRight size={15}/></button></form>:data?<p>An active membership includes one ticket each membership year.</p>:null}
 {error&&<p role="alert">{error}</p>}
 {!!past.length&&<details className={styles.past}><summary>Previous tickets</summary>{past.map(t=><a key={t.id} href={`/api/account/tickets/${t.id}`}>{t.eventLabel}<Download size={14}/></a>)}</details>}
 </div></section>;
}
