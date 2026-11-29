import Link from 'next/link';
import {redirect} from 'next/navigation';
import AdminNav from '../../../components/admin/AdminNav';
import {AdminExit} from '../../../components/trades/AdminLogin';
import {tradeActor} from '../../../lib/trades/access';
import {inventoryProfitCards} from '../../../lib/inventory-profit-store';
import ProfitDashboard from '../../../components/admin/ProfitDashboard';
import styles from '../../../components/trades/trades.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'Profit & loss · Slab Supply Co.',robots:{index:false,follow:false}};
export default async function ProfitPage(){
 const actor=await tradeActor();if(!actor)redirect('/trade-admin');if(!actor.admin)return <main className={styles.adminLogin}><h1>Admin access required.</h1><AdminExit/></main>;
 const cards=await inventoryProfitCards().catch(()=>null);
 return <main className={styles.adminShell}><header className={styles.adminTop}><div><Link href="/">Slab Supply Co.</Link><h1>Profit & loss</h1></div><AdminNav/></header>{cards?<ProfitDashboard cards={cards}/>:<p role="alert">Inventory costs could not load. Refresh to try again.</p>}</main>;
}
