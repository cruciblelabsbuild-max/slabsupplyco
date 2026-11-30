import {tradeActor} from '../../../../lib/trades/access';
import {purchaseLimits,savePurchaseLimits,validDealLimit} from '../../../../lib/purchase-limits';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store'};
export async function GET(){const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});try{return Response.json(await purchaseLimits(),{headers});}catch{return Response.json({message:'Purchase limits could not be loaded.'},{status:503,headers});}}
export async function PATCH(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({message:'Invalid request origin.'},{status:403,headers});
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});
 try{const raw=await request.text();if(raw.length>512)return Response.json({message:'Request too large.'},{status:413,headers});const body=JSON.parse(raw);if(!validDealLimit(body?.dealCards))return Response.json({message:'Choose a whole number from 1 to 100.'},{status:400,headers});return Response.json(await savePurchaseLimits(body.dealCards,actor.member.id),{headers});}catch{return Response.json({message:'Purchase limits could not be saved.'},{status:503,headers});}
}
