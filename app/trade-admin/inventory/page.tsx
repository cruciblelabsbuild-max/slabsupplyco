import Link from 'next/link';
import {redirect} from 'next/navigation';
import {tradeActor} from '../../../lib/trades/access';
import InventoryManager from '../../../components/admin/InventoryManager';
import inventoryStyles from '../../../components/admin/InventoryManager.module.css';
import {AdminExit} from '../../../components/trades/AdminLogin';
import styles from '../../../components/trades/trades.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'Inventory · Slab Supply Co.',robots:{index:false,follow:false}};
export default async function InventoryPage(){
 const actor=await tradeActor();if(!actor)redirect('/trade-admin');if(!actor.admin)return <main className={styles.adminLogin}><h1>Admin access required.</h1><AdminExit/></main>;
 return <main className={styles.adminShell}><header className={`${styles.adminTop} ${inventoryStyles.pageHeader}`}><div><Link href="/">Slab Supply Co.</Link><h1>Inventory</h1></div><nav><Link href="/trade-admin">Trade desk</Link><Link href="/trade-admin/analytics">Analytics</Link><Link href="/trade-admin/orders">Orders</Link><Link href="/trade-admin/inventory" aria-current="page">Inventory</Link><Link href="/trade-admin/pricing">Card pricing</Link><Link href="/trade-admin/tickets">Member tickets</Link><AdminExit/></nav></header><InventoryManager/></main>;
}
