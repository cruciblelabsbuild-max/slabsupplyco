import {clerkClient} from '@clerk/nextjs/server';
import {inventoryDb} from './inventory-db';
import {ensureCredit} from './store-credit';
export const referralReviewSql=`NOT EXISTS(SELECT 1 FROM ssc_wallet_entries w WHERE w.id='referral:'||r.invoice_id AND w.user_id=r.referrer_id AND w.amount_cents=r.amount_cents) OR (r.reversed_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM ssc_wallet_entries w WHERE w.id='referral-reversal:'||r.invoice_id AND w.user_id=r.referrer_id AND w.amount_cents=-r.amount_cents))`;
export async function adminReferralData(view:'rewards'|'codes',page:number){
 await ensureCredit();const db=inventoryDb();
 const [summary,records]=await Promise.all([
 db.query(`SELECT (SELECT count(*)::int FROM ssc_referral_codes) AS codes,count(*)::int AS total,count(*) FILTER(WHERE r.reversed_at IS NULL)::int AS earned,count(*) FILTER(WHERE r.reversed_at IS NOT NULL)::int AS reversed,coalesce(sum(r.amount_cents) FILTER(WHERE r.reversed_at IS NULL),0)::int AS credit,count(*) FILTER(WHERE ${referralReviewSql})::int AS review FROM ssc_referral_rewards r`),
 view==='rewards'?db.query(`SELECT r.referrer_id,r.invitee_id,r.code,r.amount_cents,r.created_at::text,r.reversed_at::text,(${referralReviewSql}) AS needs_review FROM ssc_referral_rewards r ORDER BY r.created_at DESC,r.invoice_id DESC LIMIT 50 OFFSET $1`,[(page-1)*50]):db.query(`SELECT c.user_id,c.code,c.created_at::text,count(r.invitee_id) FILTER(WHERE r.reversed_at IS NULL)::int AS referrals,coalesce(sum(r.amount_cents) FILTER(WHERE r.reversed_at IS NULL),0)::int AS credit FROM ssc_referral_codes c LEFT JOIN ssc_referral_rewards r ON r.code=c.code GROUP BY c.user_id,c.code,c.created_at ORDER BY c.created_at DESC,c.user_id LIMIT 50 OFFSET $1`,[(page-1)*50]),
 ]);
 const ids=[...new Set(records.flatMap(row=>view==='rewards'?[row.referrer_id,row.invitee_id]:[row.user_id]))] as string[];
 const members:Record<string,{name:string;email:string}>={};let identitiesUnavailable=false;
 try{if(ids.length){const users=(await(await clerkClient()).users.getUserList({userId:ids,limit:100})).data;for(const user of users)members[user.id]={name:[user.firstName,user.lastName].filter(Boolean).join(' ')||'Member',email:user.emailAddresses.find(e=>e.id===user.primaryEmailAddressId)?.emailAddress||''};}}catch{identitiesUnavailable=true;}
 return {summary:summary[0] as {codes:number;total:number;earned:number;reversed:number;credit:number;review:number},records,members,identitiesUnavailable};
}
