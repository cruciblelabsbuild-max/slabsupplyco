import Link from "next/link";
import {redirect} from "next/navigation";
import {tradeActor} from "../../../lib/trades/access";
import {readPricingRecords} from "../../../lib/card-pricing-store";
import {catalogSnapshot} from "../../../lib/inventory-catalog";
import PricingEditor from "../../../components/admin/PricingEditor";
import {AdminExit} from "../../../components/trades/AdminLogin";
import styles from "../../../components/trades/trades.module.css";
export const dynamic="force-dynamic";
export const metadata={title:"Card pricing · Slab Supply Co.",robots:{index:false,follow:false}};
export default async function PricingPage(){
 const actor=await tradeActor();if(!actor)redirect("/trade-admin");
 if(!actor.admin)return <main className={styles.adminLogin}><h1>Admin access required.</h1><AdminExit/></main>;
 const records=await readPricingRecords().catch(()=>null);
 return <main className={styles.adminShell}><header className={styles.adminTop}><div><Link href="/">Slab Supply Co.</Link><h1>Card pricing</h1></div><nav><Link href="/trade-admin">Trade desk</Link><Link href="/trade-admin/analytics">Analytics</Link><Link href="/trade-admin/orders">Orders</Link><Link href="/trade-admin/inventory">Inventory</Link><Link href="/trade-admin/pricing" aria-current="page">Card pricing</Link><Link href="/trade-admin/tickets">Member tickets</Link><AdminExit/></nav></header>{records?<PricingEditor cards={(await catalogSnapshot()).products.map(({slug,name,grade,image})=>({slug,name,grade,image}))} initialRecords={records}/>:<p role="alert">Prices could not be loaded. Refresh this page to try again.</p>}</main>;
}
