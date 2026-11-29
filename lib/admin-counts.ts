import {ensureAffiliates} from './affiliates';
import {stripeMode} from './stripe-mode';
import {inventoryDb} from './inventory-db';
import {ensureCredit} from './store-credit';
import {ensureCatalog} from './inventory-catalog';
import {ensureTickets} from './tickets/store';
import {listTrades} from './trades/store';
import {ensureOrderAdmin,getAdminOrder} from './admin-orders';
import {tradeNeedsAdminAction,orderNeedsAdminAction,type AdminCounts,type AdminSection} from './admin-actions';
import {referralReviewSql} from './admin-referrals';
let cached:{mode:string;expires:number;value:AdminCounts}|undefined;
let running:Promise<AdminCounts>|undefined;
export async function adminActionCounts(fresh=false){
 const mode=stripeMode();if(!fresh&&cached?.mode===mode&&cached.expires>Date.now())return cached.value;
 if(running)return running;
 running=(async()=>{
 const db=inventoryDb();const tasks:[AdminSection,()=>Promise<number>][]=[
 ['trades',async()=>(await listTrades()).filter(tradeNeedsAdminAction).length],
 ['tickets',async()=>{await ensureTickets();return Number((await db`SELECT count(*)::int AS total FROM ssc_member_tickets WHERE delivered_at IS NULL`)[0].total);}],
 ['inventory',async()=>{await ensureCatalog();return Number((await db`SELECT count(*)::int AS total FROM ssc_inventory_import_rows WHERE status IN ('pending','review','ready')`)[0].total);}],
 ['referrals',async()=>{await ensureAffiliates();return Number((await db.query(`SELECT ((SELECT count(*) FROM ssc_referral_rewards r WHERE ${referralReviewSql})+(SELECT count(*) FROM ssc_affiliates a WHERE (SELECT coalesce(sum(amount_cents),0) FROM ssc_affiliate_commissions WHERE affiliate_id=a.id AND reversed_at IS NULL)>(SELECT coalesce(sum(amount_cents),0) FROM ssc_affiliate_payments WHERE affiliate_id=a.id)))::int AS total`))[0].total);}],
 ['orders',async()=>{
  await ensureOrderAdmin();await ensureCredit();
  const rows=await db`SELECT c.session_id FROM ssc_checkouts c LEFT JOIN ssc_order_shipping s ON s.session_id=c.session_id LEFT JOIN ssc_order_admin a ON a.session_id=c.session_id WHERE c.status IN ('paid','conflict') AND cardinality(c.slugs)>0 AND c.session_id IS NOT NULL AND a.handed_off_at IS NULL AND coalesce(s.status,'') NOT IN ('in_transit','delivered')`;
  let total=0;for(let i=0;i<rows.length;i+=5){const orders=await Promise.all(rows.slice(i,i+5).map(row=>getAdminOrder(row.session_id)));total+=orders.filter(orderNeedsAdminAction).length;}return total;
 }],
 ];
 const results=await Promise.allSettled(tasks.map(([,task])=>task()));const value:AdminCounts={};results.forEach((result,i)=>{value[tasks[i][0]]=result.status==='fulfilled'?result.value:null;});
 cached={mode,expires:Date.now()+20000,value};return value;
 })().finally(()=>{running=undefined;});return running;
}
