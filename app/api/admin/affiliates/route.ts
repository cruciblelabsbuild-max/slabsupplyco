import {tradeActor} from '../../../../lib/trades/access';
import {affiliateData,mutateAffiliate,AffiliateInputError} from '../../../../lib/affiliates';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
export async function GET(){const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});try{return Response.json(await affiliateData(),{headers});}catch{return Response.json({message:'Affiliates could not load. Please refresh.'},{status:503,headers});}}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({message:'Invalid request origin.'},{status:403,headers});
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});
 try{const raw=await request.text();if(raw.length>3000)return Response.json({message:'Request too large.'},{status:413,headers});let input;try{input=JSON.parse(raw);}catch{throw new AffiliateInputError('Invalid request.');}await mutateAffiliate(input,actor.member.id);return Response.json({ok:true},{headers});}catch(e){return Response.json({message:e instanceof AffiliateInputError?e.message:'Changes could not be saved. Refresh before trying again.'},{status:e instanceof AffiliateInputError?400:503,headers});}
}
