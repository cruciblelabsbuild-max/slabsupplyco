import Link from "next/link";
import {redirect} from "next/navigation";
import {tradeActor} from "../../../lib/trades/access";
import {AdminExit} from "../../../components/trades/AdminLogin";
import {businessAnalytics} from "../../../lib/business-analytics";
import AnalyticsDashboard from "../../../components/admin/AnalyticsDashboard";
import styles from "../../../components/trades/trades.module.css";
import dashboardStyles from "../../../components/admin/AnalyticsDashboard.module.css";
export const dynamic="force-dynamic";
export const maxDuration=300;
export const metadata={title:"Analytics · Slab Supply Co.",robots:{index:false,follow:false}};
export default async function AnalyticsPage(){
 const actor=await tradeActor();if(!actor)redirect("/trade-admin");if(!actor.admin)return <main className={styles.adminLogin}><h1>Admin access required.</h1><AdminExit/></main>;
 const initial=await businessAnalytics().catch(()=>null);
 return <main className={styles.adminShell}><header className={`${styles.adminTop} ${dashboardStyles.pageHeader}`}><div><Link href="/">Slab Supply Co.</Link><h1>Analytics</h1></div><nav><Link href="/trade-admin">Trade desk</Link><Link href="/trade-admin/orders">Orders</Link><Link href="/trade-admin/analytics" aria-current="page">Analytics</Link><Link href="/trade-admin/inventory">Inventory</Link><Link href="/trade-admin/pricing">Card pricing</Link><Link href="/trade-admin/tickets">Member tickets</Link><AdminExit/></nav></header><AnalyticsDashboard initial={initial}/></main>;
}
