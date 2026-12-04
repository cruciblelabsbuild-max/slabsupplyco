import Link from 'next/link';
import {redirect} from 'next/navigation';
import {tradeActor} from '../../../lib/trades/access';
import {cardOfferData} from '../../../lib/card-offers';
import CardOfferDesk from '../../../components/admin/CardOfferDesk';
import AdminNav from '../../../components/admin/AdminNav';
import {AdminExit} from '../../../components/trades/AdminLogin';
import shell from '../../../components/trades/trades.module.css';
import styles from '../../../components/admin/Referrals.module.css';
export const dynamic='force-dynamic';
export const metadata={title:'Card offers · Slab Supply Co.',robots:{index:false,follow:false}};
export default async function CardOffersPage(){const actor=await tradeActor();if(!actor)redirect('/trade-admin');if(!actor.admin)return <main className={shell.adminLogin}><h1>Admin access required.</h1><AdminExit/></main>;return <main className={shell.adminShell}><header className={shell.adminTop}><div><Link href="/">Slab Supply Co.</Link><h1>Referrals & codes</h1></div><AdminNav/></header><section className={styles.page}><nav className={styles.tabs} aria-label="Referral views"><Link href="/trade-admin/referrals?view=rewards">Referrals</Link><Link href="/trade-admin/referrals?view=codes">Member codes</Link><Link href="/trade-admin/referrals?view=affiliates">Membership codes</Link><Link href="/trade-admin/card-offers" aria-current="page">Card offers</Link></nav><CardOfferDesk initialOffers={await cardOfferData()}/></section></main>;}
