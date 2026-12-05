import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {analyticsSchema} from '../db/analytics/schema';
import {journeyCohortSql,joinReconciliationSql,journeyRowsReport} from '../lib/visitor-journeys';
import {journeySource,membershipProgress,emptyJourneyMetrics,journeySummary,paidMetaAttribution,resolveMetaAdId,verifiedMetaAds,analyticsPageLabel,type JourneySegment} from '../lib/analytics-journey-core';
import {checkoutMeasurement} from '../lib/checkout-measurement';
const ad='120253355137500758';
test('paid Meta requires recognized ad and paid source tags; all filters share identical table and funnel totals',()=>{
 assert.equal(paidMetaAttribution({source:'ig',medium:'paid_social',ad}),true);
 for(const patch of [{ad:'unknown'},{source:'direct'},{medium:'organic'}])assert.equal(paidMetaAttribution({source:'fb',medium:'paid',ad,...patch}),false);
 const base:JourneySegment={...emptyJourneyMetrics(),source:'fb',sourceKind:'meta',sourceLabel:'Meta ads',medium:'paid',campaign:'campaign',ad,adName:'Ad',device:'mobile',paidMeta:true,qaRun:null,visits:5,joins:2,clicks:1};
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

const revisedAds=[
 ['vintage-lightning-evergreen-square','120253413067880758','Vintage Lightning'],
 ['collect-more-spend-less-homepage-trio-square','120253412974710758','Collect More. Spend Less.'],
 ['it-had-to-be-a-charizard-evergreen-square','120253413093640758','It Had to Be a Charizard'],
] as const;
test('launch creative mappings require the exact source, medium, campaign and tag',()=>{
 for(const [tag,id,name] of revisedAds){
  const row={source:'meta',medium:'paid_social',campaign:'slab_supply_launch_2026',ad:tag};
  assert.equal(resolveMetaAdId(row),id);assert.equal(paidMetaAttribution(row),true);assert.equal(verifiedMetaAds[id].name,name);
  for(const patch of [{source:'direct'},{source:'facebook'},{medium:'social'},{medium:'paid'},{campaign:'other'},{campaign:undefined},{ad:tag+'-unknown'},{ad:tag.toUpperCase()},{ad:'toString'},{ad:'__proto__'}])assert.equal(resolveMetaAdId({...row,...patch}),'');
 }
 assert.equal(resolveMetaAdId({source:'fb',medium:'paid_social',ad} ),ad);
 assert.equal(resolveMetaAdId({source:'direct',medium:'paid_social',campaign:'slab_supply_launch_2026',ad}),'');
});
test('saved creative tags reclassify linked membership and card activity in totals, ad filters, and recent journeys',async()=>{
 const db=new PGlite();
 try{
  await db.exec('CREATE TABLE ssc_checkouts(session_id text,user_id text,payload jsonb)');await db.exec(analyticsSchema);
  const tags=[...revisedAds.map(([tag])=>tag),ad,''];
  for(const [i,tag] of tags.entries()){
   const id=`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`;
   await db.query(`INSERT INTO ssc_visit_sessions(id,source,medium,campaign,ad,landing,device,last_path,created_at) VALUES($1,$2,'paid_social','slab_supply_launch_2026',$3,'/','mobile','/join','2026-12-02')`,[id,i<3?'meta':i===3?'fb':'direct',tag]);
   await db.query(`INSERT INTO ssc_usage_events(session_id,event,path,created_at,intent) VALUES($1,'page_view','/join','2026-12-02','membership'),($1,'signup_start','/join','2026-12-02','membership'),($1,'auth_complete','/join','2026-12-02','membership')`,[id]);
   await db.query(`INSERT INTO ssc_marketing_checkouts(session_id,user_id,visit_id,checkout_kind,includes_membership,first_membership,created_at,paid_at) VALUES($1,'user',$2,'membership-v2',true,true,'2026-12-02','2026-12-02'),($3,'user',$2,'bag-order-v2',false,false,'2026-12-02','2026-12-02')`,['membership-'+i,id,'cards-'+i]);
  }
  const rows=(await db.query<Record<string,unknown>>(journeyCohortSql,['2026-12-01','2026-12-04'])).rows;
  const report=journeyRowsReport(rows),paid=journeySummary(report.segments,{traffic:'meta',ad:''});
  assert.equal(paid.total.visits,4);assert.equal(paid.total.memberships,4);assert.equal(paid.total.cardPurchases,4);
  for(const id of [...revisedAds.map(([,id])=>id),ad]){
   const filtered=journeySummary(report.segments,{traffic:'meta',ad:id});
   for(const metric of ['visits','joins','clicks','authCompleted','checkouts','memberships','cardCheckouts','cardPurchases'] as const)assert.equal(filtered.total[metric],1,`${id} ${metric}`);
   assert.equal(filtered.sources.length,1);assert.equal(filtered.sources[0].ad,id);
   assert.equal(report.recent.filter(row=>row.ad===id).length,1);
  }
  const direct=report.recent.find(row=>row.originalSource==='direct');assert.equal(direct?.ad,'');assert.equal(direct?.sourceLabel,'Direct / unknown');assert.equal(direct?.paidMeta,false);
  assert.equal(journeySummary(report.segments,{traffic:'all',ad:''}).total.visits,5);
  for(const metric of Object.keys(paid.total) as (keyof typeof paid.total)[])assert.equal(paid.total[metric],paid.sources.reduce((sum,row)=>sum+row[metric],0));
  const saved=(await db.query<{ad:string}>('SELECT ad FROM ssc_visit_sessions ORDER BY id')).rows;assert.deepEqual(saved.map(row=>row.ad),tags);
 }finally{await db.close();}
});

test('source categories preserve known QR and other sources without inventing Meta attribution',()=>{
 assert.equal(journeySource({source:'card_show',medium:'qr',campaign:'nyc_dec_2026',ad:'pocket_card'}).sourceKind,'qr');
 assert.equal(journeySource({source:'www.google.com',medium:'',ad:''}).sourceLabel,'www.google.com');
 assert.equal(journeySource({source:'direct',medium:'',ad:''}).sourceLabel,'Direct / unknown');
 assert.equal(journeySource({source:'meta',medium:'paid_social',campaign:'wrong',ad:'unknown'}).sourceKind,'known');
 assert.equal(journeySource({source:'meta',medium:'paid_social',ad},true).sourceKind,'historical');
});
test('all ads, QR, direct, known and historical visits share one cohort and readable membership steps; QA stays separate',async()=>{
 const db=new PGlite();try{
 await db.exec('CREATE TABLE ssc_checkouts(session_id text,user_id text,payload jsonb)');await db.exec(analyticsSchema);
 const id=(i:number)=>`10000000-0000-4000-8000-${String(i).padStart(12,'0')}`;
 const sources=[...revisedAds.map(([tag])=>({source:'meta',medium:'paid_social',campaign:'slab_supply_launch_2026',ad:tag})),{source:'fb',medium:'paid_social',campaign:'original',ad},{source:'card_show',medium:'qr',campaign:'nyc_dec_2026',ad:'pocket_card'},{source:'direct',medium:'',campaign:'',ad:''},{source:'www.google.com',medium:'',campaign:'',ad:''}];
 for(const [i,source] of sources.entries())await db.query(`INSERT INTO ssc_visit_sessions(id,source,medium,campaign,ad,landing,device,last_path,created_at,last_seen) VALUES($1,$2,$3,$4,$5,'/','mobile','/','2026-11-30','2026-12-04')`,[id(i+1),source.source,source.medium,source.campaign,source.ad]);
 const event=async(i:number,name:string,path:string,minute:number,at?:string)=>db.query(`INSERT INTO ssc_usage_events(session_id,event,path,intent,created_at,observed_at) VALUES($1,$2,$3,'membership',$4,$4)`,[id(i),name,path,at||`2026-12-04T10:${String(minute).padStart(2,'0')}:00Z`]);
 for(let i=1;i<=7;i++)await event(i,'page_view','/',0);
 for(const i of [1,2,4,5]){await event(i,'membership_details_view','/',1);await event(i,'membership_cta_click','/',2);await event(i,'page_view','/join',3);}
 await event(3,'page_view','/checkout',3);await event(3,'membership_summary_view','/checkout',4);
 for(const i of [1,2,3,4])await event(i,'signup_start',i===3?'/checkout':'/join',5);
 for(const i of [1,2,4])await event(i,'auth_required','/join',6);
 for(const i of [1,4])await event(i,'auth_complete','/join',7);
 for(const i of [1,3,4])await db.query(`INSERT INTO ssc_marketing_checkouts(session_id,user_id,visit_id,includes_membership,first_membership,checkout_kind,created_at,paid_at) VALUES($1,'user',$2,true,true,'bag-order-v2','2026-12-04T10:08:00Z',$3)`,['membership-'+i,id(i),i===1?'2026-12-04T10:09:00Z':null]);
 await db.query(`INSERT INTO ssc_marketing_checkouts(session_id,user_id,visit_id,includes_membership,first_membership,checkout_kind,created_at,paid_at) VALUES('card-only','user',$1,false,false,'bag-order-v2','2026-12-04T10:10:00Z','2026-12-04T10:11:00Z')`,[id(1)]);
 await event(8,'page_view','/join',0,'2026-11-29T10:00:00Z');await event(9,'page_view','/join',0);
 await db.query(`INSERT INTO ssc_visit_sessions(id,source,medium,campaign,ad,landing,device,last_path,created_at,qa_run_id) VALUES($1,'meta','paid_social','slab_supply_launch_2026',$2,'/','mobile','/join','2026-12-04',$1::uuid)`,[id(10),revisedAds[0][0]]);await event(10,'page_view','/join',0);await event(10,'signup_start','/join',1);
 await db.query(`INSERT INTO ssc_marketing_checkouts(session_id,user_id,visit_id,includes_membership,checkout_kind,created_at,qa_run_id) VALUES('orphan-qa','qa-user',$1,true,'membership-v2','2026-12-04T10:08:00Z',$2::uuid)`,[id(11),id(10)]);
 const rows=(await db.query<Record<string,unknown>>(journeyCohortSql,['2026-11-28','2026-12-05'])).rows,report=journeyRowsReport(rows);
 const all=journeySummary(report.segments,{traffic:'all',ad:''}),meta=journeySummary(report.segments,{traffic:'meta',ad:''});assert.equal(all.total.visits,9);assert.equal(meta.total.visits,4);assert.equal(journeySummary(report.segments,{traffic:'qa',ad:''}).total.visits,2);
 assert.equal(all.total.landings,9);assert.equal(all.total.details,4);assert.equal(all.total.signupViews,7);assert.equal(all.total.entryClicks,4);assert.equal(all.total.clicks,4);assert.equal(all.total.authRequired,3);assert.equal(all.total.authCompleted,2);assert.equal(all.total.checkouts,3);assert.equal(all.total.memberships,1);assert.equal(all.total.cardCheckouts,1);
 assert.equal(all.total.historical,1);assert.equal(all.total.missingRecords,1);
 const qr=report.recent.find(r=>r.sourceKind==='qr')!;assert.equal(qr.campaign,'nyc_dec_2026');assert.equal(qr.adName,'');assert.equal(qr.metrics.signupViews,1);
 assert.equal(report.recent.find(r=>r.id===id(2).slice(0,8))?.sourceKind,'meta');
 for(const filter of [{traffic:'all' as const,ad:''},{traffic:'meta' as const,ad:''},...revisedAds.map(([,ad])=>({traffic:'all' as const,ad}))]){
 const filtered=journeySummary(report.segments,filter),selected=report.recent.filter(r=>!r.qaRun&&(filter.traffic!=='meta'||r.paidMeta)&&(!filter.ad||r.ad===filter.ad)),progress=membershipProgress(selected);
 for(const metric of Object.keys(filtered.total) as (keyof typeof filtered.total)[])assert.equal(filtered.total[metric],filtered.sources.reduce((n,r)=>n+r[metric],0));
 for(const step of progress){assert.equal(step.count,filtered.total[step.key]);assert.ok(step.progressPercent===null||step.progressPercent<=100);}
 }
 const full=report.recent.find(r=>r.ad===revisedAds[0][1]&&!r.qaRun)!;assert.deepEqual(full.sequence.slice(0,5),['Homepage','Membership details','Join button','Join','Signup action']);assert.ok(full.sequence.includes('First paid membership'));assert.equal(full.stop,'First paid membership');
 const incomplete=report.recent.find(r=>r.ad===revisedAds[1][1])!;assert.equal(incomplete.stop,'Stopped before sign-in completed');
 const bag=report.recent.find(r=>r.ad===revisedAds[2][1])!;assert.ok(bag.sequence.includes('Membership in bag'));assert.equal(bag.metrics.signupViews,1);assert.equal(bag.metrics.authRequired,0);assert.equal(bag.metrics.details,0);
 const historic=report.recent.find(r=>r.sourceKind==='historical')!;assert.equal(historic.ad,'');assert.equal(historic.metrics.details,0);
 }finally{await db.close();}
});
