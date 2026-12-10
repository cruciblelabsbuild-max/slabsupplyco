import {getMember} from '../../../../lib/member-session';
import {scannerOfferAvailability} from '../../../../lib/membership-campaign';
import {publicFormBody,FormRequestError} from '../../../../lib/public-form-request';
import {scannerQuestion,ScannerInputError} from '../../../../lib/pocket-scanner-chat-core';
import {allowScannerChat,scannerKnowledge,pocketScannerResponse} from '../../../../lib/pocket-scanner-chat';
export const dynamic='force-dynamic';
export const maxDuration=30;
const headers={'Cache-Control':'private, no-store'};
export async function POST(request:Request){
 try{
  const question=scannerQuestion(await publicFormBody(request,20000));
  if(!await allowScannerChat(request))return Response.json({message:'A few too many questions at once. Please try again in a little while.'},{status:429,headers:{...headers,'Retry-After':'60'}});
  return Response.json(await pocketScannerResponse(question,await scannerKnowledge(),process.env,fetch,async()=>{const offer=await scannerOfferAvailability(await getMember());return offer.available?'available':'unavailable';}),{headers});
 }catch(error){
  if(error instanceof FormRequestError)return Response.json({message:'Use Slab Supply to send a short question.'},{status:error.status,headers});
  if(error instanceof ScannerInputError)return Response.json({message:error.message},{status:400,headers});
  return Response.json({message:'Couldn’t send your question. Please try again.'},{status:503,headers});
 }
}
