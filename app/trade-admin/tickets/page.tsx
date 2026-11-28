import Link from 'next/link';
import {redirect} from 'next/navigation';
import {tradeActor} from '../../../lib/trades/access';
import {AdminExit} from '../../../components/trades/AdminLogin';
import {listTickets} from '../../../lib/tickets/store';
import TicketDesk from '../../../components/tickets/TicketDesk';
import styles from '../../../components/trades/trades.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'Member tickets · Slab Supply Co.',robots:{index:false,follow:false}};
export default async function AdminTickets(){const actor=await tradeActor();if(!actor)redirect('/trade-admin');if(!actor.admin)return <main className={styles.adminLogin}><h1>Admin access required.</h1><AdminExit/></main>;const tickets=await listTickets().catch(()=>null);return <main className={styles.adminShell}><header className={styles.adminTop}><div><Link href="/">Slab Supply Co.</Link><h1>Member tickets</h1></div><nav><Link href="/trade-admin">Trade desk</Link><Link href="/trade-admin/orders">Orders</Link><Link href="/trade-admin/tickets" aria-current="page">Member tickets</Link><Link href="/trade-admin/inventory">Inventory</Link><Link href="/trade-admin/analytics">Analytics</Link><AdminExit/></nav></header><TicketDesk initial={tickets||[]} initialError={tickets?'':'Ticket requests could not load. Refresh to try again.'}/></main>;}
