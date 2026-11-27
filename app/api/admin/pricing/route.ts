import {tradeActor} from "../../../../lib/trades/access";
import {readPricingRecords,saveCardPricing} from "../../../../lib/card-pricing-store";
import {PricingError} from "../../../../lib/card-pricing";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store"};
export async function GET(){
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:"Admin access required."},{status:403,headers});
 try{return Response.json({records:await readPricingRecords()},{headers});}catch{return Response.json({message:"Prices could not be loaded. Please refresh."},{status:503,headers});}
}
export async function PATCH(request:Request){
 if(request.headers.get("origin")!==new URL(request.url).origin)return Response.json({message:"Invalid request origin."},{status:403,headers});
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:"Admin access required."},{status:403,headers});
 try{
  const raw=await request.text();if(raw.length>2000)return Response.json({message:"Request too large."},{status:413,headers});
  let body;try{body=JSON.parse(raw);}catch{throw new PricingError("Invalid price update.");}
  if(!body||typeof body!=="object"||Array.isArray(body))throw new PricingError("Invalid price update.");
  const record=await saveCardPricing(body,actor.member.id);
  if(!record)return Response.json({message:"This card was changed in another editor. Reload prices before saving."},{status:409,headers});
  return Response.json({record},{headers});
 }catch(error){return Response.json({message:error instanceof PricingError?error.message:"The price could not be saved. Your changes have not been applied."},{status:error instanceof PricingError?400:503,headers});}
}
