import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {analyticsSchema} from '../db/analytics/schema';
import {journeyCohortSql,joinReconciliationSql} from '../lib/visitor-journeys';
import {emptyJourneyMetrics,journeySummary,paidMetaAttribution,analyticsPageLabel,type JourneySegment} from '../lib/analytics-journey-core';
import {checkoutMeasurement} from '../lib/checkout-measurement';
const ad='120253355137500758';
test('paid Meta requires recognized ad and paid source tags; all filters share identical table and funnel totals',()=>{
 assert.equal(paidMetaAttribution({source:'ig',medium:'paid_social',ad}),true);
 for(const patch of [{ad:'unknown'},{source:'direct'},{medium:'organic'}])assert.equal(paidMetaAttribution({source:'fb',medium:'paid',ad,...patch}),false);
 const base:JourneySegment={...emptyJourneyMetrics(),source:'fb',medium:'paid',campaign:'campaign',ad,adName:'Ad',device:'mobile',paidMeta:true,qaRun:null,visits:5,joins:2,clicks:1};
 const segments=[base,{...base,visits:4,joins:1,qaRun:'qa'},{...base,visits:7,joins:3,source:'Unattributed',ad:'',paidMeta:false}];
 for(const traffic of ['all','meta','qa'] as const){const report=journeySummary(segments,{traffic,ad:''});for(const metric of Object.keys(report.total) as (keyof typeof report.total)[])assert.equal(report.total[metric],report.sources.reduce((n,s)=>n+s[metric],0));assert.equal(report.total.visits,traffic==='all'?12:traffic==='meta'?5:4);}
 assert.equal(journeySummary(segments,{traffic:'all',ad}).total.visits,5);assert.equal(analyticsPageLabel('/checkout'),'Bag page');
});
test('checkout starts verify owned Stripe sessions, separate membership from cards, and share stable retry IDs',()=>{
 const session={id:'cs_live_qa',livemode:true,status:'open',currency:'usd',amount_total:9900,client_reference_id:'user',metadata:{phase:'live',clerk_user_id:'user',kind:'membership-v2',membership:'founding-annual'}};
 const first=checkoutMeasurement(session,'user',true);assert.ok(first?.membership);assert.equal(first.id,checkoutMeasurement(session,'user',true)?.id);assert.equal(first.value,99);
 assert.equal(checkoutMeasurement({...session,metadata:{...session.metadata,kind:'bag-order-v2',membership:''}},'user',true)?.membership,false);
 for(const patch of [{status:'complete'},{livemode:false},{client_reference_id:'other'},{currency:'eur'},{metadata:{...session.metadata,phase:'test'}},{metadata:{...session.metadata,clerk_user_id:'other'}},{metadata:{...session.metadata,kind:'untrusted'}}])assert.equal(checkoutMeasurement({...session,...patch},'user',true),null);
});
test('date-window reconciliation includes earlier journeys and historic page IDs; card-only payments and renewals never become first memberships',async()=>{
 const db=new PGlite();
 try{
 await db.exec('CREATE TABLE ssc_checkouts(session_id text,user_id text,payload jsonb)');await db.exec(analyticsSchema);await db.exec(analyticsSchema);
 const old='00000000-0000-4000-8000-000000000001',historic='00000000-0000-4000-8000-000000000002',missing='00000000-0000-4000-8000-000000000003',qa='00000000-0000-4000-8000-000000000004';
 await db.query(`INSERT INTO ssc_visit_sessions(id,source,landing,device,last_path,created_at,qa_run_id) VALUES($1,'direct','/','mobile','/join','2026-10-01',NULL),($2,'fb','/','mobile','/join','2026-11-30',$2::uuid)`,[old,qa]);
 for(const [id,at] of [[old,'2026-11-29'],[historic,'2026-10-01'],[missing,'2026-11-30'],[qa,'2026-11-30']])await db.query(`INSERT INTO ssc_usage_events(session_id,event,path,created_at) VALUES($1,'page_view','/join',$2)`,[id,at]);
 await db.query(`INSERT INTO ssc_marketing_checkouts(session_id,user_id,visit_id,checkout_kind,includes_membership,first_membership,created_at,paid_at) VALUES('card','user',$1,'bag-order-v2',false,false,'2026-11-30','2026-11-30'),('renewal','user',$1,'membership-v2',true,false,'2026-11-30','2026-11-30'),('older-paid','user',$2,'membership-v2',true,true,'2026-10-01','2026-11-30')`,[old,missing]);
 const params=['2026-11-01','2026-12-03'],rows=(await db.query<Record<string,unknown>>(journeyCohortSql,params)).rows;
 assert.equal(rows.length,3);assert.equal(rows.find(r=>r.id===old)?.joined,true);assert.equal(rows.find(r=>r.id===old)?.card_paid,true);assert.equal(rows.find(r=>r.id===old)?.membership_paid,false);assert.equal(rows.find(r=>r.id===missing)?.membership_paid,true);assert.equal(rows.find(r=>r.id===missing)?.membership_checkout,false);assert.ok(rows.find(r=>r.id===qa)?.qa_run_id);
 const audit=(await db.query<Record<string,unknown>>(joinReconciliationSql,['2026-10-01','2026-12-03'])).rows;assert.equal(audit.length,3);assert.equal(audit.find(r=>r.session_id===historic)?.reason,'Missing journey record');
 // Tracking began Oct 1; a missing event before that is reported separately rather than attributed to an ad.
 await db.query(`UPDATE ssc_visit_sessions SET created_at='2026-11-30' WHERE id=$1`,[old]);
 const changed=(await db.query<Record<string,unknown>>(joinReconciliationSql,['2026-10-01','2026-12-03'])).rows;assert.equal(changed.find(r=>r.session_id===historic)?.reason,'Before journey tracking');assert.equal(changed.find(r=>r.session_id===missing)?.reason,'Missing journey record');
 }finally{await db.close();}
});
