import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tradeNeedsAdminAction,orderNeedsAdminAction,adminSections} from '../lib/admin-actions';
import type {Trade} from '../lib/trades/model';
import type {AdminOrder} from '../lib/admin-orders';
test('trade action badges count operator work and exclude member/carrier/automatic waiting',()=>{
 const trade=(state:Trade['state'],shipping?:Trade['shipping'])=>({state,shipping});
 for(const state of ['submitted','reviewing','delivered','received','inspecting','ready_credit','return_label'] as const)assert.equal(tradeNeedsAdminAction(trade(state)),true,state);
 for(const state of ['draft','offer_ready','more_info','revised_offer','awaiting_shipment','in_transit','return_shipped','credit_issued','declined','returned'] as const)assert.equal(tradeNeedsAdminAction(trade(state)),false,state);
 assert.equal(tradeNeedsAdminAction(trade('awaiting_label')),true);
 assert.equal(tradeNeedsAdminAction(trade('awaiting_label',{approved:true} as Trade['shipping'])),false);
 assert.equal(tradeNeedsAdminAction(trade('awaiting_label',{approved:true,needsAddress:true} as Trade['shipping'])),false);
 assert.equal(tradeNeedsAdminAction(trade('awaiting_label',{approved:true,needsCount:true} as Trade['shipping'])),true);
 assert.equal(tradeNeedsAdminAction(trade('return_requested',{approved:true,failed:true} as Trade['shipping'])),true);
});
test('order action badges exclude automatic label processing, refunded and dispatched orders',()=>{
 const base={payment:'paid',shipping:null,progress:{packedAt:null,handedOffAt:null},shippingEligible:true} as Pick<AdminOrder,'payment'|'shipping'|'progress'|'shippingEligible'>;
 const shipping=(patch:Partial<NonNullable<AdminOrder['shipping']>>)=>({id:'shipping',status:'pending',approved:true,hasLabel:false,reason:null,environment:'sandbox',creationStarted:false,...patch});
 assert.equal(orderNeedsAdminAction(base),true);
 assert.equal(orderNeedsAdminAction({...base,payment:'refunded'}),false);
 assert.equal(orderNeedsAdminAction({...base,payment:'review'}),true);
 assert.equal(orderNeedsAdminAction({...base,shipping:shipping({})}),false);
 assert.equal(orderNeedsAdminAction({...base,shipping:shipping({status:'blocked'})}),true);
 assert.equal(orderNeedsAdminAction({...base,shipping:shipping({status:'label_created',hasLabel:true})}),true);
 assert.equal(orderNeedsAdminAction({...base,shipping:shipping({status:'in_transit',hasLabel:true})}),false);
 assert.equal(orderNeedsAdminAction({...base,shipping:shipping({status:'delivered',hasLabel:true})}),false);
 assert.equal(orderNeedsAdminAction({...base,shipping:shipping({hasLabel:true}),progress:{packedAt:'now',handedOffAt:'now'}}),false);
});
test('all admin sections have stable navigation including referrals and profit comparisons',()=>{assert.equal(new Set(adminSections.map(s=>s.href)).size,9);assert.equal(adminSections.find(s=>s.id==='referrals')?.href,'/trade-admin/referrals');assert.equal(adminSections.find(s=>s.id==='profit')?.href,'/trade-admin/profit');assert.equal(adminSections.find(s=>s.id==='members')?.href,'/trade-admin/members');});
