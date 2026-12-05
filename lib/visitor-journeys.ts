import {inventoryDb} from './inventory-db';
import {ensureAnalytics} from './analytics-store';
import type {AnalyticsRange} from './analytics-core';
import {emptyJourneyMetrics,journeySource,journeySequence,journeyStop,verifiedMetaAds,type JourneyStep,type JourneySegment} from './analytics-journey-core';
export const journeyCohortSql=`WITH activity AS (
 SELECT session_id,min(created_at) AS first_at,max(observed_at) AS last_at,
 bool_or(event='page_view') AS landed,
 bool_or((event='page_view' AND path='/membership') OR event='membership_details_view') AS details,
 bool_or((event='page_view' AND path='/join') OR event='membership_summary_view') AS signup_view,
 bool_or(event='membership_cta_click') AS entry_clicked,
 bool_or(event='page_view' AND path='/join') AS joined,bool_or(event='signup_start' AND (path='/join' OR intent='membership')) AS clicked,
 bool_or(event='auth_required' AND intent='membership') AS auth_required,bool_or(event='auth_complete' AND intent='membership') AS auth_completed,
 bool_or(event='page_view' AND path LIKE '/shop/%') AS cards,bool_or(event='bag_add') AS bags
 FROM ssc_usage_events WHERE created_at>=$1::timestamptz AND created_at<$2::timestamptz GROUP BY session_id
 ), checkout_activity AS (
 SELECT visit_id,max(qa_run_id::text) AS qa_run_id,bool_or(includes_membership AND created_at>=$1::timestamptz AND created_at<$2::timestamptz) AS membership_checkout,bool_or(NOT includes_membership AND checkout_kind IN ('bag-order-v2','card-order-v1') AND created_at>=$1::timestamptz AND created_at<$2::timestamptz) AS card_checkout,
 bool_or(includes_membership AND first_membership AND paid_at IS NOT NULL AND paid_at>=$1::timestamptz AND paid_at<$2::timestamptz) AS membership_paid,
 bool_or(NOT includes_membership AND paid_at IS NOT NULL AND paid_at>=$1::timestamptz AND paid_at<$2::timestamptz) AS card_paid
 FROM ssc_marketing_checkouts WHERE (created_at>=$1::timestamptz AND created_at<$2::timestamptz) OR (paid_at>=$1::timestamptz AND paid_at<$2::timestamptz) GROUP BY visit_id
 ), cohort AS (
 SELECT id FROM ssc_visit_sessions WHERE created_at>=$1::timestamptz AND created_at<$2::timestamptz
 UNION SELECT session_id FROM activity UNION SELECT visit_id FROM checkout_activity WHERE visit_id IS NOT NULL
 ) SELECT c.id::text,v.source,v.medium,v.campaign,v.ad,v.device,coalesce(v.qa_run_id::text,k.qa_run_id) AS qa_run_id,v.id IS NULL AND a.first_at<(SELECT min(created_at) FROM ssc_visit_sessions WHERE qa_run_id IS NULL) AS historical,v.id IS NULL AS missing_record,
 coalesce(v.landing,'') AS landing,coalesce((SELECT e.path FROM ssc_usage_events e WHERE e.session_id=c.id AND e.created_at>=$1::timestamptz AND e.created_at<$2::timestamptz ORDER BY e.created_at DESC,e.id DESC LIMIT 1),v.landing,'') AS last_path,coalesce(CASE WHEN v.last_seen>=$1::timestamptz AND v.last_seen<$2::timestamptz THEN v.last_seen END,a.last_at)::text AS last_seen,
 coalesce(a.landed,false) AS landed,coalesce(a.details,false) AS details,coalesce(a.signup_view,false) AS signup_view,coalesce(a.entry_clicked,false) AS entry_clicked,coalesce(a.joined,false) AS joined,coalesce(a.clicked,false) AS clicked,coalesce(a.auth_required,false) AS auth_required,
 coalesce(a.auth_completed,false) AS auth_completed,
 coalesce(a.cards,false) AS cards,coalesce(a.bags,false) AS bags,coalesce(k.membership_checkout,false) AS membership_checkout,coalesce(k.membership_paid,false) AS membership_paid,
 coalesce(k.card_checkout,false) AS card_checkout,coalesce(k.card_paid,false) AS card_paid,
 coalesce((SELECT jsonb_agg(t.path ORDER BY t.at) FROM (SELECT path,min(created_at) AS at FROM ssc_usage_events e WHERE e.session_id=c.id AND e.event='page_view' AND e.created_at>=$1::timestamptz AND e.created_at<$2::timestamptz GROUP BY path ORDER BY at LIMIT 15)t),'[]'::jsonb) AS pages,
 coalesce((SELECT jsonb_agg(t.step ORDER BY t.at,t.sort) FROM (
 SELECT jsonb_build_object('event',e.event,'path',e.path,'at',e.created_at,'intent',e.intent) AS step,e.created_at AS at,e.id AS sort FROM ssc_usage_events e WHERE e.session_id=c.id AND e.created_at>=$1::timestamptz AND e.created_at<$2::timestamptz AND e.event<>'heartbeat'
 UNION ALL SELECT jsonb_build_object('event',CASE WHEN k.includes_membership THEN 'membership_checkout' ELSE 'card_checkout' END,'path','/checkout','at',k.created_at),k.created_at,0 FROM ssc_marketing_checkouts k WHERE k.visit_id=c.id AND k.created_at>=$1::timestamptz AND k.created_at<$2::timestamptz
 UNION ALL SELECT jsonb_build_object('event',CASE WHEN k.includes_membership THEN 'membership_paid' ELSE 'card_paid' END,'path','/checkout','at',k.paid_at),k.paid_at,1 FROM ssc_marketing_checkouts k WHERE k.visit_id=c.id AND (NOT k.includes_membership OR k.first_membership) AND k.paid_at>=$1::timestamptz AND k.paid_at<$2::timestamptz
 ORDER BY at,sort LIMIT 40)t),'[]'::jsonb) AS steps
 FROM cohort c LEFT JOIN ssc_visit_sessions v ON v.id=c.id LEFT JOIN activity a ON a.session_id=c.id LEFT JOIN checkout_activity k ON k.visit_id=c.id`;
export const joinReconciliationSql=`WITH first_tracking AS (SELECT min(created_at) AS at FROM ssc_visit_sessions WHERE qa_run_id IS NULL), joins AS (
 SELECT e.session_id,min(e.created_at) AS first_join,count(*)::int AS views FROM ssc_usage_events e LEFT JOIN ssc_visit_sessions v ON v.id=e.session_id WHERE e.event='page_view' AND e.path='/join' AND e.created_at>=$1::timestamptz AND e.created_at<$2::timestamptz AND v.qa_run_id IS NULL GROUP BY e.session_id
 ) SELECT j.session_id::text,j.first_join::text,j.views,v.created_at::text AS journey_created,(SELECT at::text FROM first_tracking) AS tracking_started,
 CASE WHEN v.id IS NULL AND j.first_join<(SELECT at FROM first_tracking) THEN 'Before journey tracking' WHEN v.id IS NULL THEN 'Missing journey record' WHEN v.created_at<$1::timestamptz OR v.created_at>=$2::timestamptz THEN 'Journey started outside selected dates' ELSE 'Recorded journey' END AS reason
 FROM joins j LEFT JOIN ssc_visit_sessions v ON v.id=j.session_id ORDER BY j.first_join`;
export function journeyRowsReport(rows:Record<string,unknown>[]){
 const groups=new Map<string,JourneySegment>();
 const recent=rows.map(r=>{
  const actual={source:String(r.source||'direct'),medium:String(r.medium||''),campaign:String(r.campaign||''),ad:String(r.ad||'')},source=journeySource(actual,Boolean(r.historical));
  const dims={source:actual.source,medium:actual.medium,campaign:actual.campaign,...source,device:String(r.device||'unknown'),qaRun:r.qa_run_id?String(r.qa_run_id):null};
  const key=JSON.stringify(dims),g=groups.get(key)||{...dims,...emptyJourneyMetrics()};
  const m={visits:1,landings:Number(!!r.landed),details:Number(!!r.details),signupViews:Number(!!r.signup_view),entryClicks:Number(!!r.entry_clicked),missingRecords:Number(!!r.missing_record&&!r.historical),joins:Number(r.joined),clicks:Number(r.clicked),authRequired:Number(r.auth_required),authCompleted:Number(r.auth_completed),checkouts:Number(r.membership_checkout),memberships:Number(r.membership_paid),cardViews:Number(r.cards),bags:Number(r.bags),cardCheckouts:Number(r.card_checkout),cardPurchases:Number(r.card_paid),historical:Number(r.historical)};
  for(const k of Object.keys(m) as (keyof typeof m)[])g[k]+=m[k];groups.set(key,g);
  const active=!!r.last_seen&&Date.parse(String(r.last_seen))>Date.now()-1800000,steps=(r.steps||[]) as JourneyStep[];
  return {...dims,metrics:m,steps,sequence:journeySequence(steps,(r.pages||[]) as string[]),stop:journeyStop(m,active),id:String(r.id).slice(0,8),originalSource:actual.source,landing:String(r.landing),lastPath:String(r.last_path)||(r.pages as string[]).at(-1)||'Unknown',lastSeen:r.last_seen?new Date(String(r.last_seen)).toISOString():null,active,purchased:Boolean(r.membership_paid||r.card_paid),pages:r.pages as string[]};
 }).sort((a,b)=>(b.lastSeen?Date.parse(b.lastSeen):0)-(a.lastSeen?Date.parse(a.lastSeen):0));
 return {segments:[...groups.values()],recent};
}
export async function visitorJourneys(range:AnalyticsRange){
 await ensureAnalytics();const db=inventoryDb(),from=new Date(range.from).toISOString(),to=new Date(range.to).toISOString();
 const [rows,reconciliation]=await Promise.all([
 db.query(journeyCohortSql,[from,to]),
 db.query(joinReconciliationSql,[from,to]),
 ]);
 const {segments,recent}=journeyRowsReport(rows);
 const tracking=(await db`SELECT min(created_at)::text AS started FROM ssc_visit_sessions WHERE qa_run_id IS NULL`)[0]?.started;
 const membershipTracking=(await db`SELECT applied_at::text AS started FROM ssc_analytics_revisions WHERE id='membership-steps-v2'`)[0]?.started;
 const joinAudit={pageVisits:reconciliation.length,recordedJourneys:reconciliation.filter(r=>r.journey_created).length,oldReportJourneys:reconciliation.filter(r=>r.reason==='Recorded journey').length,beforeTracking:reconciliation.filter(r=>r.reason==='Before journey tracking').length,missingRecords:reconciliation.filter(r=>r.reason==='Missing journey record').length,outsideStartDate:reconciliation.filter(r=>r.reason==='Journey started outside selected dates').length,visits:reconciliation.map(r=>({id:String(r.session_id).slice(0,8),firstJoin:String(r.first_join),journeyCreated:r.journey_created?String(r.journey_created):null,reason:String(r.reason)}))};
 return {segments,recent,membershipTrackingStartedAt:membershipTracking?new Date(membershipTracking).toISOString():null,trackingStartedAt:tracking?new Date(tracking).toISOString():null,joinAudit,ads:Object.entries(verifiedMetaAds).map(([id,ad])=>({id,name:ad.name}))};
}
