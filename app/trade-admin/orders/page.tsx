import Link from "next/link";
import {redirect} from "next/navigation";
import {tradeActor} from "../../../lib/trades/access";
import {AdminExit} from "../../../components/trades/AdminLogin";
import {listAdminOrders} from "../../../lib/admin-orders";
import orderStyles from "../../../components/admin/OrderDesk.module.css";
import OrderDesk from "../../../components/admin/OrderDesk";
import styles from "../../../components/trades/trades.module.css";
export const dynamic="force-dynamic";
export const metadata={title:"Orders · Slab Supply Co.",robots:{index:false,follow:false}};
export default async function AdminOrders(){
 const actor=await tradeActor();if(!actor)redirect("/trade-admin");if(!actor.admin)return <main className={styles.adminLogin}><h1>Admin access required.</h1><AdminExit/></main>;
 let initial:Awaited<ReturnType<typeof listAdminOrders>>={orders:[],nextCursor:null},initialError="";
 try{initial=await listAdminOrders();}catch{initialError="Orders could not load. Refresh to try again.";}
 return <main className={styles.adminShell}><header className={`${styles.adminTop} ${orderStyles.pageHeader}`}><div><Link href="/">Slab Supply Co.</Link><h1>Orders</h1></div><nav><Link href="/trade-admin">Trade desk</Link><Link href="/trade-admin/analytics">Analytics</Link><Link href="/trade-admin/orders" aria-current="page">Orders</Link><Link href="/trade-admin/inventory">Inventory</Link><Link href="/trade-admin/pricing">Card pricing</Link><Link href="/trade-admin/tickets">Member tickets</Link><AdminExit/></nav></header><OrderDesk initial={initial} initialError={initialError}/></main>;
}
