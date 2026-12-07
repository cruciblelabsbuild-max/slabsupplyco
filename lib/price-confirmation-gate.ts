import type {PriceCheckOffer} from './price-check-core';
export type CommittedConfirmationAmounts={memberCents:number;savingsCents:number};

/** A fresh approval survives intermediate React commits and is consumed once. */
export class PriceConfirmationGate{
 private approval:PriceCheckOffer|null=null;
 private amounts:CommittedConfirmationAmounts|null=null;
 private originReady=false;
 constructor(private readonly slug:string){}
 get pending(){return this.approval!==null;}
 approve(offer:PriceCheckOffer){
  if(offer.slug!==this.slug){this.clear();return;}
  this.approval={...offer};
 }
 commit(amounts:CommittedConfirmationAmounts|null){this.amounts=amounts?{memberCents:amounts.memberCents,savingsCents:amounts.savingsCents}:null;}
 origin(ready:boolean){this.originReady=ready;}
 consume():PriceCheckOffer|null{
  const offer=this.approval,amounts=this.amounts;
  if(!offer||!amounts||!this.originReady||amounts.memberCents!==offer.finalCents||amounts.savingsCents!==offer.retailCents-offer.finalCents)return null;
  this.approval=null;
  return offer;
 }
 clear(){this.approval=null;this.amounts=null;this.originReady=false;}
}
