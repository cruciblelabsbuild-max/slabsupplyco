type ShelfCard={slug:string;retail:number;member:number};

/** A rotating three-price introduction, followed by every other card in savings order. */
export function homepageShelfOrder<T extends ShelfCard>(cards:readonly T[],chooseIndex:(count:number)=>number):T[]{
 const sorted=[...cards].sort((a,b)=>(b.retail-b.member)-(a.retail-a.member));
 const buckets=[
  sorted.filter(card=>card.member>300),
  sorted.filter(card=>card.member>=100&&card.member<=300),
  sorted.filter(card=>card.member<100),
 ];
 const opening=buckets.filter(bucket=>bucket.length).map(bucket=>bucket[chooseIndex(Math.min(3,bucket.length))]);
 const selected=new Set(opening.map(card=>card.slug));
 return [...opening,...sorted.filter(card=>!selected.has(card.slug))];
}
