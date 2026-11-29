import {calculateCardPrice} from './card-pricing';
export type ProfitCard={slug:string;name:string;grade:string;image:string;retailCents:number;discountBps:number;fullCostCents:number|null;quantity:number;saleChannel?:"member-deal"|"grail"};
export function profitScenario(card:ProfitCard,changeBps:number){
 if(!Number.isSafeInteger(changeBps)||Math.abs(changeBps)>9900)throw Error('Choose a discount change between −99 and 99 percentage points.');
 const discountBps=Math.max(0,Math.min(9900,card.discountBps+changeBps));
 const currentCents=calculateCardPrice(card.retailCents,card.discountBps).member*100;
 let saleCents:number|null=null;try{saleCents=calculateCardPrice(card.retailCents,discountBps).member*100;}catch{/* A scenario below the storefront minimum cannot be sold. */}
 return {discountBps,currentCents,saleCents,currentProfitCents:card.fullCostCents===null?null:currentCents-card.fullCostCents,profitCents:card.fullCostCents===null||saleCents===null?null:saleCents-card.fullCostCents};
}
export function profitTotals(cards:ProfitCard[],changeBps:number){
 let costCents=0,salesCents=0,profitCents=0,currentProfitCents=0,missingCosts=0,units=0,invalidUnits=0,positiveContributionCents=0,lossCents=0,currentSalesCents=0;
 for(const card of cards){const result=profitScenario(card,changeBps);units+=card.quantity;currentSalesCents+=result.currentCents*card.quantity;
  if(card.fullCostCents===null)missingCosts+=card.quantity;
  if(result.saleCents===null){invalidUnits+=card.quantity;continue;}salesCents+=result.saleCents*card.quantity;
  if(card.fullCostCents!==null){costCents+=card.fullCostCents*card.quantity;profitCents+=result.profitCents!*card.quantity;positiveContributionCents+=Math.max(0,result.profitCents!)*card.quantity;lossCents+=Math.min(0,result.profitCents!)*card.quantity;currentProfitCents+=result.currentProfitCents!*card.quantity;}
 }
 return {costCents,salesCents,profitCents,currentProfitCents,missingCosts,units,invalidUnits,positiveContributionCents,lossCents,currentSalesCents};
}
