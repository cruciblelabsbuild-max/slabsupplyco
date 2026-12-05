import {test} from "node:test";
import assert from "node:assert/strict";
import {analyticsRange,summarizeSales,validUsage,matchesInventoryOrder,dayMs,type AnalyticsSale} from "../lib/analytics-core";
import {summarizeMemberInterests} from "../lib/member-interest-summary";
test("analytics ranges include the final day and compare an equally long prior period",()=>{
 const range=analyticsRange("2026-11-01","2026-11-07",new Date("2026-11-27T12:00:00Z"));
 assert.equal(range.days,7);assert.equal(range.to-range.from,7*dayMs);assert.equal(range.from-range.previousFrom,7*dayMs);
 assert.equal(new Date(range.to).toISOString(),"2026-11-08T00:00:00.000Z");
 assert.throws(()=>analyticsRange("2026-02-30","2026-03-01"));
 assert.throws(()=>analyticsRange("2026-11-08","2026-11-01"));
 assert.throws(()=>analyticsRange("2028-01-01","2028-01-02",new Date("2026-11-27")));
});
test("bundled memberships, renewals and refunds do not inflate card revenue or average order value",()=>{
 const sales:AnalyticsSale[]=[{id:"bundle",at:100,userId:"one",cardCents:20000,membershipCents:9900,refundCents:3000,items:[{slug:"one",name:"Card one",cents:12000},{slug:"two",name:"Card two",cents:8000}]},{id:"membership",at:110,userId:"two",cardCents:0,membershipCents:9900,refundCents:0,items:[]},{id:"renewal:invoice",at:120,userId:"one",cardCents:0,membershipCents:14900,refundCents:0,items:[]},{id:"outside",at:200,userId:"three",cardCents:100,membershipCents:0,refundCents:0,items:[]}];
 const summary=summarizeSales(sales,100,200);
 assert.equal(summary.cardCents,20000);assert.equal(summary.membershipCents,34700);assert.equal(summary.netCents,51700);assert.equal(summary.refundCents,3000);assert.equal(summary.orders,1);assert.equal(summary.averageOrderCents,20000);assert.equal(summary.newMembers,2);assert.equal(summary.units,2);
 assert.equal(summarizeSales([],0,200).averageOrderCents,0);
});
test("usage ingestion accepts only known events and non-sensitive paths",()=>{
 const event={session:"c610bf1a-e19c-4a99-ae04-89ce86843501",event:"page_view",path:"/shop/launch-psyduck"};
 assert.equal(validUsage(event),true);assert.equal(validUsage({...event,path:"/trade-admin"}),false);assert.equal(validUsage({...event,path:"/join?email=private@example.com"}),false);
 assert.equal(validUsage({...event,path:"/api/checkout"}),false);assert.equal(validUsage({...event,session:"arbitrary"}),false);assert.equal(validUsage({...event,event:"bag_add",slug:"launch-psyduck"}),true);assert.equal(validUsage({...event,event:"bag_add",slug:"../../private"}),false);
});
test("member interests count people rather than repeated mentions and group consistent themes",()=>{
 const result=summarizeMemberInterests([{favoritePokemon:"Gengar, gengar & Snorlax",collectingFocus:"Japanese vintage Japanese promos"},{favoritePokemon:"gengar",collectingFocus:"PSA 10 illustration rares and 151"},{}]);
 assert.deepEqual(result.favorites,[{name:"Gengar",count:2},{name:"Snorlax",count:1}]);assert.equal(result.completed,2);assert.equal(result.total,3);assert.equal(result.themes.find(t=>t.name==="Japanese cards")?.count,1);assert.equal(result.themes.find(t=>t.name==="Illustration rares")?.count,1);
});

test("sales require the exact inventory-backed units, excluding retired and partial orders",()=>{
 assert.equal(matchesInventoryOrder(["launch-one","launch-two"],["launch-two","launch-one"]),true);
 assert.equal(matchesInventoryOrder(["retired-card"],["launch-one"]),false);
 assert.equal(matchesInventoryOrder(["launch-one"],["launch-one","launch-two"]),false);
 assert.equal(matchesInventoryOrder(["launch-one","launch-one"],["launch-one","launch-two"]),false);
 assert.equal(matchesInventoryOrder([],[]),false);
});

test('membership observations accept only their intended public surfaces and membership intent',()=>{
 const base={session:'c610bf1a-e19c-4a99-ae04-89ce86843501',intent:'membership'};
 for(const [event,path] of [['membership_details_view','/'],['membership_details_view','/membership'],['membership_summary_view','/join'],['membership_summary_view','/checkout'],['membership_cta_click','/shop']])assert.equal(validUsage({...base,event,path}),true);
 for(const [event,path,intent] of [['membership_details_view','/shop','membership'],['membership_summary_view','/account','membership'],['membership_summary_view','/checkout','cards'],['membership_cta_click','/join','browse']])assert.equal(validUsage({...base,event,path,intent}),false);
});
