import {tradeActor} from '../../../../lib/trades/access';
import {adminActionCounts} from '../../../../lib/admin-counts';
export const dynamic='force-dynamic';
export const maxDuration=300;
export async function GET(request:Request){const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers:{'Cache-Control':'private, no-store'}});return Response.json({counts:await adminActionCounts(new URL(request.url).searchParams.get('fresh')==='1')},{headers:{'Cache-Control':'private, no-store'}});}
