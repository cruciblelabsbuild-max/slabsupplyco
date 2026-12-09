import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {analyticsSchema} from '../db/analytics/schema';
import {journeyCohortSql,journeyRowsReport} from '../lib/visitor-journeys';
import {emptyJourneyMetrics,journeyReachedMembershipStep,membershipJourneyStages,journeyMatches,membershipSalesAdId,type JourneyFilter} from '../lib/analytics-journey-core';

test('step filtering uses recorded actions and keeps progressed visits without inventing skipped actions',()=>{
 const complete=emptyJourneyMetrics();for(const [key] of membershipJourneyStages)complete[key]=1;
 const skipped={...emptyJourneyMetrics(),checkouts:1,memberships:1};
 for(const [step] of membershipJourneyStages){
  assert.equal(journeyReachedMembershipStep({metrics:complete},step),true);
  assert.equal(journeyReachedMembershipStep({metrics:skipped},step),step==='checkouts'||step==='memberships');
 }
 assert.equal(journeyReachedMembershipStep({metrics:emptyJourneyMetrics()},'all'),true);
 assert.equal(journeyReachedMembershipStep({metrics:{...emptyJourneyMetrics(),cardCheckouts:1,cardPurchases:1}},'checkouts'),false);
 assert.equal(journeyReachedMembershipStep({metrics:{...emptyJourneyMetrics(),cardPurchases:1}},'memberships'),false);
});

test('membership steps intersect the traffic/ad cohort without card-only, renewal or QA leakage',async()=>{
 const db=new PGlite();try{
  await db.exec('CREATE TABLE ssc_checkouts(session_id text,user_id text,payload jsonb)');await db.exec(analyticsSchema);
  const id=(n:number)=>`60000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
  for(const i of [1,2,3,4,5])await db.query(`INSERT INTO ssc_visit_sessions(id,source,medium,ad,landing,device,last_path,created_at,qa_run_id) VALUES($1,$2,'paid_social',$3,'/membership','mobile','/join','2026-12-09',$4::uuid)`,[id(i),i===2?'tiktok':i===3?'direct':'meta',i===2?'tiktok-creative':i===3?'':membershipSalesAdId,i===4?id(99):null]);
  for(const [event,path] of [['page_view','/membership'],['membership_cta_click','/membership'],['page_view','/join'],['signup_start','/join'],['auth_complete','/join']])await db.query(`INSERT INTO ssc_usage_events(session_id,event,path,intent,created_at) VALUES($1,$2,$3,'membership','2026-12-09')`,[id(1),event,path]);
  await db.query(`INSERT INTO ssc_usage_events(session_id,event,path,intent,created_at) VALUES($1,'signup_start','/checkout','cards','2026-12-09'),($1,'auth_complete','/checkout','cards','2026-12-09')`,[id(2)]);
  for(const i of [1,2,3,4,5])await db.query(`INSERT INTO ssc_marketing_checkouts(session_id,user_id,visit_id,checkout_kind,includes_membership,first_membership,created_at,paid_at,qa_run_id) VALUES($1,'user',$2,$3,$4,$5,'2026-12-09','2026-12-09',$6::uuid)`,['session'+i,id(i),i===2?'bag-order-v2':'membership-v2',i!==2,i!==2&&i!==5,i===4?id(99):null]);
  const report=journeyRowsReport((await db.query<Record<string,unknown>>(journeyCohortSql,['2026-12-09','2026-12-10'])).rows);
  const select=(filter:JourneyFilter,step:Parameters<typeof journeyReachedMembershipStep>[1])=>report.recent.filter(row=>journeyMatches(row,filter)).filter(row=>journeyReachedMembershipStep(row,step));
  const all:JourneyFilter={traffic:'all',ad:''};
  assert.equal(select(all,'all').length,4);assert.equal(select(all,'signupViews').length,1);assert.equal(select(all,'authCompleted').length,1);assert.equal(select(all,'checkouts').length,3);assert.equal(select(all,'memberships').length,2);
  assert.equal(select({traffic:'meta',ad:membershipSalesAdId},'checkouts').length,2);
  assert.equal(select({traffic:'meta',ad:membershipSalesAdId},'memberships').length,1);
  assert.equal(select({traffic:'tiktok',ad:''},'checkouts').length,0);assert.equal(select({traffic:'tiktok',ad:'tiktok:tiktok-creative'},'authCompleted').length,0);
  assert.equal(select({traffic:'qa',ad:''},'memberships').length,1);
  // Narrowing the list never mutates the broader report used for funnel/source totals.
  assert.equal(report.recent.filter(row=>journeyMatches(row,all)).length,4);
 }finally{await db.close();}
});
