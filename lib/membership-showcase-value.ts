/** Gross illustrative value: round each line before adding, without deducting membership. */
export const membershipTicketEstimate=39;
export function membershipValue(grail:{retail:number;member:number}|null,deal:{retail:number;member:number}|null,ticket=membershipTicketEstimate){
 const savings=(card:{retail:number;member:number}|null)=>card&&Number.isFinite(card.retail)&&Number.isFinite(card.member)?Math.max(0,Math.round(card.retail-card.member)):0;
 const grailSavings=savings(grail),dealSavings=savings(deal),ticketValue=Math.max(0,Math.round(ticket));
 return {grailSavings,dealSavings,ticketValue,total:grailSavings+dealSavings+ticketValue};
}
export function membershipDealOrder<T extends {name:string}>(cards:readonly T[]){
 const preferred=cards.find(c=>/mewtwo ex #151\b/i.test(c.name))||cards.find(c=>/mewtwo/i.test(c.name));
 return preferred?[preferred,...cards.filter(c=>c!==preferred)]:[...cards];
}
