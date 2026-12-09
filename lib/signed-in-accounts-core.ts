import {journeySource} from './analytics-journey-core';
import {excludedProfile} from './meta/core';
import {verifiedPrimaryEmail} from './complimentary-membership';

export type SignedInProfile={id:string;firstName:string|null;lastName:string|null;lastSignInAt:number|null;lastActiveAt:number|null;privateMetadata:Record<string,unknown>;primaryEmailAddressId:string|null;emailAddresses:{id:string;emailAddress:string;verification:{status:string}|null}[]};
export type SignedInAccount={id:string;name:string;email:string|null;lastSignInAt:string|null;lastActiveAt:string|null;stage:string;membershipCheckout:boolean;firstPaidAt:string|null;sourceLabel:string;sourceDetail:string;journeyLinked:boolean};
export type SignedInAccountsReport={accounts:SignedInAccount[];trackingStartedAt:string|null;truncated:boolean;identityUnavailable:boolean};
export type AccountActivity=Record<string,unknown>;
const timestamp=(value:unknown)=>{const at=typeof value==='number'?value:typeof value==='string'?Date.parse(value):NaN;return Number.isFinite(at)?at:null;};
const iso=(at:number|null)=>at===null?null:new Date(at).toISOString();
const latest=(values:(number|null)[])=>{const valid=values.filter((v):v is number=>v!==null);return valid.length?Math.max(...valid):null;};

/** Account identities come only from Clerk; attribution comes only from a reliably linked visit. */
export function signedInAccountRows(profiles:SignedInProfile[],activity:AccountActivity[],range:{from:number;to:number}):SignedInAccount[]{
 const inRange=(value:unknown)=>{const at=timestamp(value);return at!==null&&at>=range.from&&at<range.to?at:null;};
 const rows:SignedInAccount[]=[];
 for(const profile of profiles){
  const email=verifiedPrimaryEmail(profile);
  if(excludedProfile(profile)||email?.endsWith('@slabsupply.co'))continue;
  const all=activity.filter(row=>row.user_id===profile.id),live=all.filter(row=>!row.qa_run_id);
  // A QA-only checkout/sign-in must not re-enter live reporting through Clerk's directory.
  if(all.length&&!live.length)continue;
  const clerkSignIn=inRange(profile.lastSignInAt),lastSignIn=latest([clerkSignIn,...live.map(row=>inRange(row.last_sign_in_at))]);
  if(!live.length&&lastSignIn===null)continue;
  const lastActive=latest([lastSignIn,inRange(profile.lastActiveAt),...live.map(row=>inRange(row.last_active_at))]);
  const ranked=live.map(row=>{
   const linked=!!row.visit_id&&!!row.visit_exists&&Number(row.account_count)===1;
   const rank=inRange(row.first_paid_at)!==null?7:row.membership_checkout?6:linked&&row.auth_completed?5:linked&&row.signup_clicked?4:linked&&row.signup_view?3:linked&&row.entry_clicked?2:linked&&row.details?1:0;
   return {row,linked,rank};
  }).sort((a,b)=>b.rank-a.rank||(timestamp(b.row.last_active_at)||0)-(timestamp(a.row.last_active_at)||0));
  const best=ranked[0],linked=best?.linked||false;
  const source=linked?journeySource({source:String(best.row.source||'direct'),medium:String(best.row.medium||''),campaign:String(best.row.campaign||''),ad:String(best.row.ad||'')}):null;
  const stages=['Signed in','Membership details viewed','Become a member clicked','Membership signup viewed','Signup action clicked','Sign-in completed','Membership Stripe checkout created','First paid membership recorded'];
  rows.push({id:profile.id,name:[profile.firstName,profile.lastName].filter(Boolean).join(' ')||'Collector',email,lastSignInAt:iso(lastSignIn),lastActiveAt:iso(lastActive),stage:stages[best?.rank||0],membershipCheckout:live.some(row=>!!row.membership_checkout),firstPaidAt:iso(latest(live.map(row=>inRange(row.first_paid_at)))),sourceLabel:source?.adName||source?.sourceLabel||'Journey not linked',sourceDetail:source?[String(best.row.campaign||''),source.ad].filter(Boolean).join(' · '):'',journeyLinked:linked});
 }
 return rows.sort((a,b)=>(timestamp(b.lastActiveAt)||0)-(timestamp(a.lastActiveAt)||0)||a.id.localeCompare(b.id));
}
