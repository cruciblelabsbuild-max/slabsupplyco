type ListingCard = {slug:string;productSlug?:string;name:string};

export function cardListingTitle(card:ListingCard){
 return (card.productSlug||card.slug)==="launch-starters"?`${card.name} · Sequential Set`:card.name;
}
