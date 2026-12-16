/** Shared by server routing and saved chat display; contains no offer eligibility or pricing data. */
export function scannerPricingExplanationQuestion(message:string){
 const q=message.toLowerCase().normalize('NFKC').replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 if(!/\bmembers?(?: only)? (?:card )?(?:prices?|pricing)\b/.test(q)&&!/\bcard (?:prices?|pricing)\b.+\bmembers\b/.test(q))return false;
 const offer=/\b(?:slab10|coupons?|promo(?:tion)?|(?:discount|offer) codes?|extra discounts?|extra savings)\b/.test(q);
 const declined=/\b(?:no|without|dont want|do not want) (?:any |a )?(?:coupons?|codes?|offers?|discounts?)\b/.test(q);
 if(offer&&!declined)return false;
 return /\b(?:h?ow (?:do|does) .+ work|how are .+ (?:set|calculated|determined)|what (?:do|does) .+ mean|why (?:are|is) .+ (?:lower|low|cheaper|different)|explain|understand|tell me about|difference between)\b/.test(q)||/^(?:(?:whats|what is) (?:the )?members?(?: only)? (?:card )?pricing|what are (?:the |your )?members?(?: only)? (?:card )?prices)$/.test(q);
}
