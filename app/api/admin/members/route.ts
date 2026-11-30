import {tradeActor} from '../../../../lib/trades/access';
import {listAdminMembers} from '../../../../lib/admin-members';
export const runtime='nodejs';
const headers={'Cache-Control':'no-store'};
export async function GET(request:Request){
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});
 try{return Response.json(await listAdminMembers(new URL(request.url).searchParams.get('cursor')||undefined),{headers});}
 catch{return Response.json({message:'Members could not load. Please refresh to try again.'},{status:503,headers});}
}
