import type {Trade} from './trades/model';
import type {AdminOrder} from './admin-orders';
export type AdminSection='trades'|'orders'|'members'|'inventory'|'pricing'|'tickets'|'referrals'|'analytics'|'profit';
export type AdminCounts=Partial<Record<AdminSection,number|null>>;
export const adminSections:{id:AdminSection;href:string;label:string}[]=[
 {id:'members',href:'/trade-admin/members',label:'Members'},
 {id:'trades',href:'/trade-admin',label:'Trade desk'},{id:'orders',href:'/trade-admin/orders',label:'Orders'},{id:'inventory',href:'/trade-admin/inventory',label:'Inventory'},{id:'pricing',href:'/trade-admin/pricing',label:'Card pricing'},{id:'tickets',href:'/trade-admin/tickets',label:'Member tickets'},{id:'referrals',href:'/trade-admin/referrals',label:'Referrals & codes'},{id:'analytics',href:'/trade-admin/analytics',label:'Analytics'},{id:'profit',href:'/trade-admin/profit',label:'Profit & loss'},
];
export function tradeNeedsAdminAction(trade:Pick<Trade,'state'|'shipping'>){
 if(['submitted','reviewing','legacy_quoted','delivered','received','inspecting','ready_credit','return_label'].includes(trade.state))return true;
 if(!['awaiting_label','return_requested'].includes(trade.state))return false;
 const shipping=trade.shipping;
 return !shipping?.approved||!!shipping.needsCount||!!shipping.failed;
}
export function orderNeedsAdminAction(order:Pick<AdminOrder,'payment'|'shipping'|'progress'|'shippingEligible'>){
 if(order.payment==='refunded')return false;
 if(order.payment!=='paid')return true;
 if(order.shipping?.status==='delivered'||order.shipping?.status==='in_transit'||order.progress.handedOffAt)return false;
 if(!order.shippingEligible||!order.shipping?.approved)return true;
 return order.shipping.hasLabel||['blocked','error','unknown','voided'].includes(order.shipping.status);
}
