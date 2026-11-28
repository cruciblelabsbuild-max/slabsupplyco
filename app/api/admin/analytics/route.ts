import {tradeActor} from "../../../../lib/trades/access";
import {businessAnalytics} from "../../../../lib/business-analytics";
import {analyticsRange} from "../../../../lib/analytics-core";
export const dynamic="force-dynamic";
export const maxDuration=300;
export async function GET(request:Request){
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:"Admin access required."},{status:403,headers:{"Cache-Control":"private, no-store"}});
 const params=new URL(request.url).searchParams;
 try{analyticsRange(params.get("start"),params.get("end"));}catch{return Response.json({message:"Choose valid dates, up to one year and ending today or earlier."},{status:400});}
 try{return Response.json(await businessAnalytics(params.get("start"),params.get("end"),params.get("fresh")==="1"),{headers:{"Cache-Control":"private, no-store"}});}catch{return Response.json({message:"Analytics could not load. Please refresh."},{status:503});}
}
