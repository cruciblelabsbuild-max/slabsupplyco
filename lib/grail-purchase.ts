import type {InventoryCard} from './member-selection';
export type GrailPurchaseWindow={slug:string;startsAt:string;endsAt:string|null;verified:boolean};
/** The browser countdown is presentation; availability is enforced again at checkout. */
export function grailPurchaseError(slugs:readonly string[],selection:readonly Pick<InventoryCard,'slug'|'saleChannel'>[],windows:readonly GrailPurchaseWindow[],activeMember:boolean,now=Date.now()):string|null{
 for(const slug of slugs){
  const releases=windows.filter(w=>w.slug===slug);
  if(!releases.length&&selection.find(c=>c.slug===slug)?.saleChannel!=='grail')continue;
  if(!activeMember)return 'An active membership is required for grail drops.';
  if(!releases.some(w=>w.verified&&Number.isFinite(Date.parse(w.startsAt))&&Date.parse(w.startsAt)<=now&&(!w.endsAt||Date.parse(w.endsAt)>now)))return 'This grail is not available yet. Check Grail drops for its release.';
 }
 return null;
}
export async function assertGrailPurchase(slugs:string[],selection:InventoryCard[],userId:string){
 const {ensureGrails}=await import('./grail-data'),{inventoryDb}=await import('./inventory-db');
 await ensureGrails();
 const rows=await inventoryDb()`SELECT c.inventory_slug AS slug,d.starts_at::text AS "startsAt",d.ends_at::text AS "endsAt",c.source_verified AS verified FROM ssc_grail_drop_cards c JOIN ssc_grail_drops d ON d.month=c.drop_month WHERE c.inventory_slug=ANY(${slugs}::text[])` as GrailPurchaseWindow[];
 if(!rows.length&&!selection.some(c=>slugs.includes(c.slug)&&c.saleChannel==='grail'))return;
 const {membershipForUser}=await import('./member-subscription');
 const error=grailPurchaseError(slugs,selection,rows,(await membershipForUser(userId)).state==='active-test');
 if(error)throw Error(error);
}
