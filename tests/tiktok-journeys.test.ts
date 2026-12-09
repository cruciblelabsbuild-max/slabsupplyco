import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {analyticsSchema} from '../db/analytics/schema';
import {journeyCohortSql,journeyRowsReport} from '../lib/visitor-journeys';
import {journeySource,journeySummary,journeyMatches,membershipProgress,tiktokAttribution,paidTikTokAttribution,membershipSalesAdId,type JourneyFilter} from '../lib/analytics-journey-core';
import {landingAttribution} from '../lib/attribution';

test('TikTok source classification accepts real TikTok sources and requires paid tags to claim an ad',()=>{
 for(const source of ['tiktok','TikTok','tiktok.com','www.tiktok.com','m.tiktok.com','vm.tiktok.com','vt.tiktok.com']){
  const actual={source,medium:'',campaign:'',ad:''};
  assert.equal(tiktokAttribution(actual),true);assert.equal(paidTikTokAttribution(actual),false);assert.equal(journeySource(actual).sourceKind,'tiktok');assert.equal(journeySource(actual).sourceLabel,'TikTok · source only');
  for(const medium of ['paid_social','paid-social','cpc','cpm'])assert.equal(paidTikTokAttribution({...actual,medium}),true);
 }
 for(const source of ['nottiktok.com','tiktok.com.evil.example','tiktokads.example','www.tiktok.com@evil.example','direct','meta'])assert.equal(tiktokAttribution({source}),false);
 const paid=journeySource({source:'tiktok',medium:'paid_social',campaign:'launch',ad:'what-99-gets-you'});
 assert.equal(paid.sourceLabel,'TikTok ads');assert.equal(paid.ad,'what-99-gets-you');assert.equal(paid.paidMeta,false);assert.equal(paid.paidTikTok,true);
 assert.equal(journeySource({source:'www.tiktok.com',medium:'',ad:'creative'}).sourceLabel,'TikTok · source only');
 for(const ad of ['{{ad.id}}','__CID__'])assert.equal(journeySource({source:'tiktok',medium:'paid_social',ad}).ad,'');
 assert.equal(journeySource({source:'tiktok',medium:'paid_social',ad:'one'},true).sourceKind,'historical');
});

test('TikTok referral and explicit paid tags survive the existing safe landing parser',()=>{
 const referral=landingAttribution('https://www.slabsupply.co/','https://www.tiktok.com/','mobile');
 assert.equal(referral.source,'www.tiktok.com');assert.equal(referral.medium,'');assert.equal(journeySource(referral).sourceKind,'tiktok');
 const tagged=landingAttribution('https://www.slabsupply.co/membership?utm_source=tiktok&utm_medium=paid_social&utm_campaign=launch&utm_content=what-99-gets-you&ad_id=123456&email=private@example.com','','mobile');
 assert.equal(tagged.source,'tiktok');assert.equal(tagged.ad,'123456');assert.equal(tagged.campaign,'launch');assert.equal(paidTikTokAttribution(tagged),true);assert.equal(JSON.stringify(tagged).includes('private@example.com'),false);
});

test('saved TikTok visits reclassify without a migration; full journeys, funnel and table share each filtered cohort',async()=>{
 const db=new PGlite();try{
  await db.exec('CREATE TABLE ssc_checkouts(session_id text,user_id text,payload jsonb)');await db.exec(analyticsSchema);
  const id=(n:number)=>`50000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
  const dims=[...Array.from({length:31},()=>({source:'www.tiktok.com',medium:'',campaign:'',ad:'',qa:null as string|null})),{source:'tiktok',medium:'paid_social',campaign:'launch',ad:'what-99-gets-you',qa:null},{source:'tiktok',medium:'paid_social',campaign:'launch',ad:membershipSalesAdId,qa:null},{source:'tiktok',medium:'organic',campaign:'profile',ad:'profile-link',qa:null},{source:'meta',medium:'paid_social',campaign:'slab_supply_memberships_2026',ad:membershipSalesAdId,qa:null},{source:'direct',medium:'',campaign:'',ad:'',qa:null},{source:'tiktok',medium:'paid_social',campaign:'qa',ad:'what-99-gets-you',qa:id(99)}];
  for(const [i,d] of dims.entries()){
   await db.query(`INSERT INTO ssc_visit_sessions(id,source,medium,campaign,ad,landing,device,last_path,created_at,last_seen,qa_run_id) VALUES($1,$2,$3,$4,$5,'/membership','mobile','/join','2026-12-08','2026-12-09',$6::uuid)`,[id(i+1),d.source,d.medium,d.campaign,d.ad,d.qa]);
   await db.query(`INSERT INTO ssc_usage_events(session_id,event,path,intent,created_at) VALUES($1,'page_view','/membership','membership','2026-12-09'),($1,'membership_cta_click','/membership','membership','2026-12-09'),($1,'page_view','/join','membership','2026-12-09')`,[id(i+1)]);
  }
  for(const i of [32,33,37])await db.query(`INSERT INTO ssc_marketing_checkouts(session_id,user_id,visit_id,checkout_kind,includes_membership,first_membership,created_at,paid_at,qa_run_id) VALUES($1,'user',$2,'membership-v2',true,$3,'2026-12-09',$4::timestamptz,$5::uuid)`,['membership-'+i,id(i),i===32,i===32?'2026-12-09':null,i===37?id(99):null]);
  await db.query(`INSERT INTO ssc_marketing_checkouts(session_id,user_id,visit_id,checkout_kind,includes_membership,first_membership,created_at,paid_at) VALUES('cards','user',$1,'bag-order-v2',false,false,'2026-12-09','2026-12-09')`,[id(33)]);
  const rows=(await db.query<Record<string,unknown>>(journeyCohortSql,['2026-12-09','2026-12-10'])).rows,report=journeyRowsReport(rows);
  assert.equal(report.recent.length,37);assert.ok(report.recent.length>30);
  const filters:JourneyFilter[]=[{traffic:'all',ad:''},{traffic:'tiktok',ad:''},{traffic:'tiktok-paid',ad:''},{traffic:'meta',ad:''},{traffic:'qa',ad:''},{traffic:'all',ad:membershipSalesAdId},{traffic:'all',ad:'tiktok:'+membershipSalesAdId}];
  const expected=[36,34,2,1,1,1,1];
  for(const [i,filter] of filters.entries()){
   const summary=journeySummary(report.segments,filter),selected=report.recent.filter(row=>journeyMatches(row,filter));
   assert.equal(summary.total.visits,expected[i]);assert.equal(selected.length,expected[i]);
   for(const metric of Object.keys(summary.total) as (keyof typeof summary.total)[])assert.equal(summary.total[metric],summary.sources.reduce((sum,row)=>sum+row[metric],0));
   assert.equal(membershipProgress(selected)[0].count,expected[i]);
  }
  const paid=journeySummary(report.segments,{traffic:'tiktok-paid',ad:''});assert.equal(paid.total.checkouts,2);assert.equal(paid.total.memberships,1);assert.equal(paid.total.cardPurchases,1);
  const legacy=report.recent.filter(row=>row.source==='www.tiktok.com');assert.equal(legacy.length,31);assert.ok(legacy.every(row=>row.sourceKind==='tiktok'&&!row.paidTikTok));
  assert.equal(report.recent.find(row=>row.source==='direct')?.sourceKind,'direct');
  assert.equal((await db.query<{source:string}>(`SELECT source FROM ssc_visit_sessions WHERE id=$1`,[id(1)])).rows[0].source,'www.tiktok.com');
 }finally{await db.close();}
});
