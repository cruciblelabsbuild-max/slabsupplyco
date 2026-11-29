import {catalogSnapshot} from "../../../../lib/inventory-catalog";
import {resolveCardAddress} from "../../../../lib/card-url";
import {auth,clerkClient} from "@clerk/nextjs/server";
import {publicFormBody,FormRequestError} from "../../../../lib/public-form-request";
import {validUsage} from "../../../../lib/analytics-core";
import {ensureAnalytics} from "../../../../lib/analytics-store";
import {inventoryDb} from "../../../../lib/inventory-db";
export async function POST(request:Request){
 try{
  const body=await publicFormBody(request,1600);
  if(!validUsage(body))return new Response(null,{status:400});
  if(/bot|crawler|spider|headless|preview|prerender/i.test(request.headers.get("user-agent")||"")||request.headers.get("dnt")==="1")return new Response(null,{status:204});
  const {userId}=await auth();if(userId&&(await(await clerkClient()).users.getUser(userId)).privateMetadata.tradeAdmin===true)return new Response(null,{status:204});
  await ensureAnalytics();const db=inventoryDb(),session=String(body.session),event=String(body.event),path=String(body.path),slug=event==="bag_add"?String(body.slug):path.startsWith("/shop/")?(resolveCardAddress((await catalogSnapshot()).units,path.slice(6))?.productSlug||""):"";
  await db`INSERT INTO ssc_usage_events(session_id,event,path,slug) SELECT ${session}::uuid,${event},${path},${slug} WHERE (SELECT count(*) FROM ssc_usage_events WHERE session_id=${session}::uuid AND created_at>now()-interval '1 hour')<300 ON CONFLICT DO NOTHING`;
  return new Response(null,{status:204});
 }catch(error){return new Response(null,{status:error instanceof FormRequestError?error.status:503});}
}
