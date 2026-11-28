export type FulfillmentProgress={packedAt:string|null;handedOffAt:string|null};
export type OrderShippingStatus={id:string;status:string;reason:string|null;approved:boolean;hasLabel:boolean;trackingNumber?:string;trackingUrl?:string;carrier?:string;environment:string;creationStarted:boolean};
export type OrderPaymentStatus="paid"|"refunded"|"partially-refunded"|"review";
export function orderFlow(payment:OrderPaymentStatus,shipping:OrderShippingStatus|null,progress:FulfillmentProgress,eligible=true){
 if(payment!=="paid")return {group:"attention",label:payment==="refunded"?"Refunded":payment==="partially-refunded"?"Partially refunded":"Payment review",next:"Review payment before fulfillment"};
 if(!eligible)return {group:"attention",label:"Review required",next:"Historical order requires fulfillment review"};
 if(shipping?.status==="delivered")return {group:"completed",label:"Delivered",next:"Fulfillment complete"};
 if(shipping?.status==="in_transit")return {group:"transit",label:"In transit",next:"Track delivery"};
 if(shipping&&["blocked","error","unknown","voided"].includes(shipping.status))return {group:"attention",label:"Shipping needs review",next:shipping.reason||"Review shipping exception"};
 if(!shipping?.approved)return {group:"ready",label:"Ready for review",next:"Review order and approve shipping"};
 if(!shipping.hasLabel)return {group:"ready",label:"Label pending",next:"Waiting for shipping label"};
 if(progress.handedOffAt)return {group:"transit",label:"Handed to carrier",next:"Awaiting carrier scan"};
 if(progress.packedAt)return {group:"ready",label:"Packed",next:"Hand package to carrier"};
 return {group:"ready",label:"Ready to pack",next:"Download label and pack cards"};
}
export function canRetryOrderShipping(shipping:OrderShippingStatus|null){return !!shipping&&!shipping.creationStarted&&["blocked","error"].includes(shipping.status)&&shipping.approved;}

export function canRecordOrderProgress(payment:OrderPaymentStatus,shipping:OrderShippingStatus|null,progress:FulfillmentProgress,action:"pack"|"handoff",eligible=true){
 return payment==="paid"&&eligible&&!!shipping?.hasLabel&&!["blocked","error","unknown","voided","delivered"].includes(shipping.status)&&(action==="pack"||!!progress.packedAt);
}
