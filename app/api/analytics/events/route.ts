import {measurementQa} from '../../../../lib/measurement-qa';
import {catalogSnapshot} from "../../../../lib/inventory-catalog";
import {resolveCardAddress} from "../../../../lib/card-url";
import {auth,clerkClient} from "@clerk/nextjs/server";
import {publicFormBody,FormRequestError} from "../../../../lib/public-form-request";
import {validUsage} from "../../../../lib/analytics-core";
import {ensureAnalytics} from "../../../../lib/analytics-store";
import {recordSignedInVisit} from "../../../../lib/signed-in-visits";
import {inventoryDb} from "../../../../lib/inventory-db";
import {cleanAttribution} from '../../../../lib/attribution';
import {analyticsExclusionCookie,adsOptOutCookie,cookiePresent,privacyBlocked,excludedProfile} from '../../../../lib/meta/core';
export async function POST(request:Request){
 try{
  const body=await publicFormBody(request,3000);
  if(!validUsage(body))return new Response(null,{status:400});
  // Meta's explicit browser setup checks must not inflate the business report.
  const qa=await measurementQa(request);
  if(!qa&&cleanAttribution(body.attribution).source==='qa')return new Response(null,{status:204});
  try{if(new URL(request.headers.get('referer')||'').searchParams.get('utm_source')==='qa')return new Response(null,{status:204});}catch{}
  if(/bot|crawler|spider|headless|preview|prerender/i.test(request.headers.get("user-agent")||"")||privacyBlocked(request.headers)||!qa&&cookiePresent(request.headers.get('cookie')||'',analyticsExclusionCookie)||cookiePresent(request.headers.get('cookie')||'',adsOptOutCookie))return new Response(null,{status:204});
  const {userId}=await auth();if(!qa&&userId&&excludedProfile(await(await clerkClient()).users.getUser(userId)))return new Response(null,{status:204,headers:{'Set-Cookie':`${analyticsExclusionCookie}=1; Path=/; Max-Age=31536000; SameSite=Lax; Secure`}});
  if(body.event==='auth_complete'&&!userId)return new Response(null,{status:204});
  await ensureAnalytics();const db=inventoryDb(),session=String(body.session),event=String(body.event),path=String(body.path),slug=event==="bag_add"?String(body.slug):path.startsWith("/shop/")?(resolveCardAddress((await catalogSnapshot()).units,path.slice(6))?.productSlug||""):"";
  const a=cleanAttribution(body.attribution);
  await db`INSERT INTO ssc_visit_sessions(id,source,medium,campaign,ad,adset,landing,device,last_path,qa_run_id) VALUES(${session}::uuid,${a.source},${a.medium},${a.campaign},${a.ad},${a.adset},${a.landing},${a.device},${path},${qa?.id||null}::uuid) ON CONFLICT(id) DO UPDATE SET last_seen=now(),last_path=excluded.last_path`;
  await recordSignedInVisit(db,session,userId,event);
  if(event==='heartbeat')return new Response(null,{status:204});
  await db`INSERT INTO ssc_usage_events(session_id,event,path,slug,intent) SELECT ${session}::uuid,${event},${path},${slug},${String(body.intent||'')} WHERE (SELECT count(*) FROM ssc_usage_events WHERE session_id=${session}::uuid AND created_at>now()-interval '1 hour')<300 ON CONFLICT(session_id,event,path,slug,bucket) DO UPDATE SET observed_at=now()`;
  return new Response(null,{status:204});
 }catch(error){return new Response(null,{status:error instanceof FormRequestError?error.status:503});}
}
