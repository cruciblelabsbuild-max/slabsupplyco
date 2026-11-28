import {test} from "node:test";
import assert from "node:assert/strict";
import {orderFlow,canRetryOrderShipping,canRecordOrderProgress,type OrderShippingStatus} from "../lib/admin-order-flow";
const progress={packedAt:null,handedOffAt:null};
const label:OrderShippingStatus={id:"job",status:"label_created",reason:null,approved:true,hasLabel:true,environment:"sandbox",creationStarted:true};
test("fulfillment moves from approval through packing and carrier handoff without claiming delivery",()=>{
 assert.equal(orderFlow("paid",null,progress).label,"Ready for review");
 assert.equal(orderFlow("paid",{...label,status:"pending",hasLabel:false},progress).label,"Label pending");
 assert.equal(orderFlow("paid",label,progress).label,"Ready to pack");
 assert.equal(orderFlow("paid",label,{...progress,packedAt:"2026-11-27"}).label,"Packed");
 assert.equal(orderFlow("paid",label,{packedAt:"2026-11-27",handedOffAt:"2026-11-27"}).label,"Handed to carrier");
 assert.equal(orderFlow("paid",{...label,status:"in_transit"},progress).label,"In transit");
 assert.equal(orderFlow("paid",{...label,status:"delivered"},progress).label,"Delivered");
});
test("refunds and unverifiable payments never offer normal fulfillment",()=>{
 for(const payment of ["refunded","partially-refunded","review"] as const)assert.equal(orderFlow(payment,label,progress).group,"attention");
 assert.equal(orderFlow("paid",null,progress,false).group,"attention");
});
test("shipping exceptions require review, and uncertain purchases never receive a simple retry",()=>{
 for(const status of ["blocked","error","unknown","voided"])assert.equal(orderFlow("paid",{...label,status},progress).group,"attention");
 assert.equal(canRetryOrderShipping({...label,status:"blocked",creationStarted:false}),true);
 assert.equal(canRetryOrderShipping({...label,status:"blocked"}),false);
 assert.equal(canRetryOrderShipping({...label,status:"unknown"}),false);
 assert.equal(canRetryOrderShipping(null),false);
});

test("packing and handoff require verified payment, a label and prior packing",()=>{
 assert.equal(canRecordOrderProgress("paid",label,progress,"pack"),true);
 assert.equal(canRecordOrderProgress("paid",label,progress,"handoff"),false);
 assert.equal(canRecordOrderProgress("paid",label,{...progress,packedAt:"2026-11-27"},"handoff"),true);
 assert.equal(canRecordOrderProgress("paid",{...label,hasLabel:false},progress,"pack"),false);
 assert.equal(canRecordOrderProgress("refunded",label,progress,"pack"),false);
 assert.equal(canRecordOrderProgress("paid",{...label,status:"voided"},progress,"pack"),false);
 assert.equal(canRecordOrderProgress("paid",label,progress,"pack",false),false);
});
