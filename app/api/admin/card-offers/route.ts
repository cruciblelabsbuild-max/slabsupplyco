import {tradeActor} from '../../../../lib/trades/access';
import {publicFormBody,FormRequestError} from '../../../../lib/public-form-request';
import {cardOfferData,saveCardOffer} from '../../../../lib/card-offers';
import {CardOfferError} from '../../../../lib/card-offer-core';
const headers={'Cache-Control':'private, no-store'};
export async function GET(){const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});try{return Response.json({offers:await cardOfferData()},{headers});}catch{return Response.json({message:'Card offers could not load.'},{status:503,headers});}}
export async function POST(request:Request){
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});
 try{const body=await publicFormBody(request,3000);await saveCardOffer(body,actor.member.id);return Response.json({ok:true},{headers});}catch(error){return Response.json({message:error instanceof CardOfferError?error.message:error instanceof FormRequestError?'Invalid request.':'Changes could not be saved. Refresh and try again.'},{status:error instanceof FormRequestError?error.status:error instanceof CardOfferError?400:503,headers});}
}
