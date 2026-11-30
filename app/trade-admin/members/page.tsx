import AdminNav from '../../../components/admin/AdminNav';
import MemberDirectory from '../../../components/admin/MemberDirectory';
import {AdminExit} from '../../../components/trades/AdminLogin';
import {tradeActor} from '../../../lib/trades/access';
import {listAdminMembers} from '../../../lib/admin-members';
import {redirect} from 'next/navigation';
import Link from 'next/link';
import styles from '../../../components/trades/trades.module.css';
import orderStyles from '../../../components/admin/OrderDesk.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'Members · Slab Supply Co.',robots:{index:false,follow:false}};
export default async function AdminMembers(){
 const actor=await tradeActor();if(!actor)redirect('/trade-admin');if(!actor.admin)return <main className={styles.adminLogin}><h1>Admin access required.</h1><AdminExit/></main>;
 let initial:Awaited<ReturnType<typeof listAdminMembers>>={members:[],nextCursor:null},initialError='';
 try{initial=await listAdminMembers();}catch{initialError='Members could not load. Refresh to try again.';}
 return <main className={styles.adminShell}><header className={`${styles.adminTop} ${orderStyles.pageHeader}`}><div><Link href="/">Slab Supply Co.</Link><h1>Members</h1></div><AdminNav/></header><MemberDirectory initial={initial} initialError={initialError}/></main>;
}
