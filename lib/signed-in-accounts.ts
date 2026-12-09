import {clerkClient} from '@clerk/nextjs/server';
import {inventoryDb} from './inventory-db';
import {ensureAnalytics} from './analytics-store';
import type {AnalyticsRange} from './analytics-core';
import {signedInAccountRows,type SignedInAccountsReport,type SignedInProfile} from './signed-in-accounts-core';

export const signedInAccountsSql=`WITH identity_activity AS (
 SELECT s.user_id,s.session_id AS visit_id,v.qa_run_id::text,s.last_authenticated_at AS last_active_at,s.last_sign_in_at
 FROM ssc_signed_in_visits s JOIN ssc_visit_sessions v ON v.id=s.session_id
 WHERE (s.last_authenticated_at>=$1::timestamptz AND s.last_authenticated_at<$2::timestamptz) OR (s.last_sign_in_at>=$1::timestamptz AND s.last_sign_in_at<$2::timestamptz)
 UNION ALL
 SELECT m.user_id,m.visit_id,coalesce(m.qa_run_id::text,v.qa_run_id::text),greatest(CASE WHEN m.created_at>=$1::timestamptz AND m.created_at<$2::timestamptz THEN m.created_at END,CASE WHEN m.paid_at>=$1::timestamptz AND m.paid_at<$2::timestamptz THEN m.paid_at END),NULL::timestamptz
 FROM ssc_marketing_checkouts m LEFT JOIN ssc_visit_sessions v ON v.id=m.visit_id
 WHERE (m.created_at>=$1::timestamptz AND m.created_at<$2::timestamptz) OR (m.paid_at>=$1::timestamptz AND m.paid_at<$2::timestamptz)
 ), identities AS (
 SELECT user_id,visit_id,qa_run_id,max(last_active_at) AS last_active_at,max(last_sign_in_at) AS last_sign_in_at FROM identity_activity GROUP BY user_id,visit_id,qa_run_id
 ), known_accounts AS (
 SELECT visit_id,count(DISTINCT user_id)::int AS account_count FROM (
 SELECT session_id AS visit_id,user_id FROM ssc_signed_in_visits
 UNION SELECT visit_id,user_id FROM ssc_marketing_checkouts WHERE visit_id IS NOT NULL
 ) owners GROUP BY visit_id
 ) SELECT i.user_id,i.visit_id::text,i.qa_run_id,i.last_active_at::text,i.last_sign_in_at::text,v.id IS NOT NULL AS visit_exists,coalesce(a.account_count,0) AS account_count,v.source,v.medium,v.campaign,v.ad,
 coalesce(e.details,false) AS details,coalesce(e.entry_clicked,false) AS entry_clicked,coalesce(e.signup_view,false) AS signup_view,coalesce(e.signup_clicked,false) AS signup_clicked,coalesce(e.auth_completed,false) AS auth_completed,
 coalesce(k.membership_checkout,false) AS membership_checkout,k.first_paid_at::text
 FROM identities i LEFT JOIN ssc_visit_sessions v ON v.id=i.visit_id LEFT JOIN known_accounts a ON a.visit_id=i.visit_id
 LEFT JOIN LATERAL (
 SELECT bool_or((event='page_view' AND path='/membership') OR event='membership_details_view') AS details,bool_or(event='membership_cta_click') AS entry_clicked,
 bool_or((event='page_view' AND path='/join') OR event='membership_summary_view') AS signup_view,bool_or(event='signup_start' AND (intent='membership' OR path='/join')) AS signup_clicked,bool_or(event='auth_complete' AND intent='membership') AS auth_completed
 FROM ssc_usage_events WHERE session_id=i.visit_id AND created_at>=$1::timestamptz AND created_at<$2::timestamptz
 ) e ON a.account_count=1
 LEFT JOIN LATERAL (
 SELECT bool_or(includes_membership AND created_at>=$1::timestamptz AND created_at<$2::timestamptz) AS membership_checkout,max(paid_at) FILTER(WHERE includes_membership AND first_membership AND paid_at>=$1::timestamptz AND paid_at<$2::timestamptz) AS first_paid_at
 FROM ssc_marketing_checkouts m WHERE m.user_id=i.user_id AND m.visit_id IS NOT DISTINCT FROM i.visit_id AND m.qa_run_id IS NULL
 ) k ON i.qa_run_id IS NULL
 ORDER BY i.last_active_at DESC LIMIT 5001`;

export async function signedInAccounts(range:AnalyticsRange):Promise<SignedInAccountsReport>{
 await ensureAnalytics();
 const db=inventoryDb(),client=await clerkClient(),profiles=new Map<string,SignedInProfile>();
 const [activity,revisions]=await Promise.all([db.query(signedInAccountsSql,[new Date(range.from).toISOString(),new Date(range.to).toISOString()]),db`SELECT applied_at::text FROM ssc_analytics_revisions WHERE id='signed-in-accounts-v1'`]);
 let truncated=activity.length>5000,identityUnavailable=false;
 // Clerk stores the latest sign-in timestamp, not a complete historical sign-in log.
 try{
  for(let offset=0;offset<1000;offset+=100){
   const page=await client.users.getUserList({lastSignInAtAfter:range.from-1,lastSignInAtBefore:range.to,orderBy:'-last_sign_in_at',limit:100,offset});
   for(const user of page.data)profiles.set(user.id,user);
   if(offset+page.data.length>=page.totalCount||!page.data.length)break;
   if(offset===900)truncated=true;
  }
 }catch{identityUnavailable=true;}
 const missing=[...new Set(activity.slice(0,5000).filter(row=>!row.qa_run_id).map(row=>String(row.user_id)))].filter(id=>!profiles.has(id));
 for(let i=0;i<missing.length;i+=100){
  try{const page=await client.users.getUserList({userId:missing.slice(i,i+100),limit:100});for(const user of page.data)profiles.set(user.id,user);}catch{identityUnavailable=true;}
 }
 return {accounts:signedInAccountRows([...profiles.values()],activity.slice(0,5000),range),trackingStartedAt:revisions[0]?.applied_at?new Date(revisions[0].applied_at).toISOString():null,truncated,identityUnavailable};
}
