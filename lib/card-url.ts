import type {LaunchCard} from './launch-inventory';

type CardAddress = Pick<LaunchCard,'name'|'set'|'year'|'language'|'grade'>;
/** Public addresses describe the card; inventory and checkout keep their existing IDs. */
export function cardUrlSlug(card:CardAddress){
 return [card.name,card.set,card.year,card.language,card.grade].join(' ').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’‘]/g,'').replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
}
export const cardUrl=(card:CardAddress)=>`/shop/${cardUrlSlug(card)}`;
export function resolveCardAddress<T extends CardAddress & {slug:string;productSlug?:string}>(cards:readonly T[],address:string):T|undefined{
 return cards.find(card=>card.slug===address||card.productSlug===address)||cards.find(card=>cardUrlSlug(card)===address);
}
