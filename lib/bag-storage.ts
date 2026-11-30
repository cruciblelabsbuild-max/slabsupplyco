import {maxBagCards} from './bag';
export type BagStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export const legacyBagKey='ssc_shopping_bag_v1';
export const bagStorageKey=(userId:string|null)=>`ssc_shopping_bag_v2_${userId||'guest'}`;
export function savedBag(storage:BagStorage,userId:string|null):string[]{
 try{const value=JSON.parse(storage.getItem(bagStorageKey(userId))||'[]');return Array.isArray(value)?value.filter((v):v is string=>typeof v==='string'):[];}catch{return [];}
}
export function saveBag(storage:BagStorage,userId:string|null,slugs:string[]){
 const safe=[...new Set(slugs.filter(slug=>typeof slug==='string'&&/^(?:selection|launch|inventory)-[a-z0-9-]{1,100}$/.test(slug)))].slice(0,maxBagCards);
 storage.setItem(bagStorageKey(userId),JSON.stringify(safe));
}
/** Unowned legacy bags cannot safely be assigned to an account. Guests carry their own picks into signup. */
export function prepareBag(storage:BagStorage,userId:string|null){
 storage.removeItem(legacyBagKey);
 if(!userId)return;
 const guest=savedBag(storage,null);
 if(guest.length)saveBag(storage,userId,[...savedBag(storage,userId),...guest]);
 storage.removeItem(bagStorageKey(null));
}
