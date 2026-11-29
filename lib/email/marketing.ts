import {createHash} from 'node:crypto';
import {inventoryDb} from '../inventory-db';
import {ensureEmail,enqueueEmail,emailPreference} from './store';
import {ensureActivation} from '../membership-activation';
import {catalogSnapshot} from '../inventory-catalog';
import {pricingSnapshot} from '../card-pricing-store';
import {membershipForUser} from '../member-subscription';
import {memberReferral} from '../referrals';
import {campaignOccurrence,campaignWeek,type MemberCampaign} from './cadence';
let ready:Promise<void>|undefined;
export function ensureMemberMarketing(){return ready||=(async()=>{await ensureEmail();await ensureActivation();const db=inventoryDb();await db.transaction([db`INSERT INTO ssc_email_config(key,value) VALUES('member_marketing_started_at',now()::text) ON CONFLICT DO NOTHING`,db`CREATE TABLE IF NOT EXISTS ssc_email_deal_features(week date PRIMARY KEY,product_slug text NOT NULL,created_at timestamptz NOT NULL DEFAULT now())`]);})().catch(e=>{ready=undefined;throw e;});}
export async function availableFeaturedDeal(productSlug:string){
 const {products,units}=await catalogSnapshot(),card=products.find(c=>c.slug===productSlug);if(!card||card.saleChannel==='grail'||!card.description?.trim())return null;
 const available=await inventoryDb()`SELECT slug FROM ssc_inventory WHERE status='available' AND slug=ANY(${units.filter(u=>u.productSlug===productSlug).map(u=>u.slug)}::text[]) ORDER BY slug LIMIT 1`;
 const price=(await pricingSnapshot())[productSlug];if(!available[0]||!price)return null;
 return {...card,...price,unitSlug:String(available[0].slug)};
}
async function weeklyFeature(now:number){
 const db=inventoryDb(),week=campaignWeek(now),saved=(await db`SELECT product_slug FROM ssc_email_deal_features WHERE week=${week}::date`)[0];if(saved)return String(saved.product_slug);
 const available=await db`SELECT DISTINCT u.product_slug FROM ssc_catalog_units u JOIN ssc_inventory i ON i.slug=u.slug JOIN ssc_catalog_products p ON p.slug=u.product_slug WHERE i.status='available' AND p.card->>'saleChannel' IS DISTINCT FROM 'grail' ORDER BY u.product_slug`;
 if(!available.length)return null;
 // Rotate the available catalog without inventing stock or changing storefront prices.
 const recent=await db`SELECT product_slug FROM ssc_email_deal_features WHERE week>=${week}::date-28 AND week<${week}::date`;
 const fresh=available.filter(row=>!recent.some(previous=>previous.product_slug===row.product_slug)),pool=fresh.length?fresh:available;
 const seed=createHash('sha256').update(week).digest().readUInt32BE(0),slug=String(pool[seed%pool.length].product_slug);
 await db`INSERT INTO ssc_email_deal_features(week,product_slug) VALUES(${week}::date,${slug}) ON CONFLICT DO NOTHING`;
 return String((await db`SELECT product_slug FROM ssc_email_deal_features WHERE week=${week}::date`)[0].product_slug);
}
export async function collectMemberMarketing(now=Date.now()){
 await ensureMemberMarketing();const db=inventoryDb(),started=(await db`SELECT value FROM ssc_email_config WHERE key='member_marketing_started_at'`)[0].value;
 const members=await db`SELECT user_id,min(confirmed_at)::text AS joined_at FROM ssc_membership_activation GROUP BY user_id`;
 let featured:string|null|undefined;const deadline=Date.now()+45000;
 membersLoop:for(const member of members){try{
  const userId=String(member.user_id),joinedAt=new Date(member.joined_at).toISOString();
  for(const type of ['referral_reminder','member_deal_feature'] as MemberCampaign[]){
   if(Date.now()>deadline)break membersLoop;
   const occurrence=campaignOccurrence(type,joinedAt,started,now);if(!occurrence)continue;
   const id=`member-campaign:${type}:${userId}:${occurrence.dueAt}`;
   if((await db`SELECT id FROM ssc_email_outbox WHERE id=${id}`).length)continue;
   const topic=type==='referral_reminder'?'referrals':'member_deals';if(!await emailPreference(userId,topic))continue;
   if((await membershipForUser(userId)).state!=='active-test')continue;
   let extra:Record<string,string>={};
   if(type==='referral_reminder'){const referral=await memberReferral(userId);extra={code:referral.code};}
   else{if(featured===undefined)featured=await weeklyFeature(now);if(!featured||!await availableFeaturedDeal(featured))continue;extra={productSlug:featured};}
   await enqueueEmail(id,type,userId,{joinedAt,...occurrence,...extra});
  }
 }catch{console.error('Member campaign preparation deferred.');}}
}
