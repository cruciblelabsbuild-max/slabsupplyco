import {priceCheckReviews,priceCheckMetrics} from "../../../lib/price-checks";
import AdminNav from "../../../components/admin/AdminNav";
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
 const records=await readPricingRecords().catch(()=>null),metrics=await priceCheckMetrics().catch(()=>null);
 return <main className={styles.adminShell}><header className={styles.adminTop}><div><Link href="/">Slab Supply Co.</Link><h1>Card pricing</h1></div><AdminNav/></header>{metrics&&<p>Price checks: {metrics.checks} · Offers revealed: {metrics.reveals} · Paid orders with a price check: {metrics.purchases}</p>}{records?<PricingEditor priceReviews={await priceCheckReviews()} cards={(await catalogSnapshot()).products.map(({slug,name,grade,image,saleChannel})=>({slug,name,grade,image,saleChannel}))} initialRecords={records}/>:<p role="alert">Prices could not be loaded. Refresh this page to try again.</p>}</main>;
}
