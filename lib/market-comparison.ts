import type {LaunchCard} from './launch-inventory';

/** A saved sale reference supports only its reviewed comparison amount and grade. */
export function supportedMarketEstimate(card:Pick<LaunchCard,'grade'|'reference'>,estimate:number){
 const reference=card.reference;
 if(!reference||!Number.isFinite(reference.value)||reference.value<=0||!Number.isInteger(estimate)||Math.floor(reference.value)!==estimate)return false;
 const normalized=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
 if(normalized(reference.grade)!==normalized(card.grade)||!reference.source.trim()||!reference.basis.trim())return false;
 const day=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
 if(!day(reference.soldAt)||!day(reference.checkedAt)||reference.soldAt>reference.checkedAt)return false;
 try{if(new URL(reference.url).protocol!=='https:')return false;}catch{return false;}
 return !/unverified|no matching sale|no completed sale|asking price only|estimate only/i.test(reference.basis);
}

/** Use the displayed whole-dollar prices, never the configured discount percentage. */
export function marketComparison(estimate:number,member:number,supported:boolean){
 if(!supported||!Number.isSafeInteger(estimate)||!Number.isSafeInteger(member)||estimate<=0||member<=0||member>=estimate)return null;
 const savings=estimate-member;
 return {estimate,member,savings,percent:Math.floor(savings*100/estimate)};
}
