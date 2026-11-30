import {purchaseLimits} from '../../../lib/purchase-limits';
export const dynamic='force-dynamic';
export async function GET(){try{return Response.json(await purchaseLimits(),{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({message:'Purchase limits could not be checked.'},{status:503});}}
