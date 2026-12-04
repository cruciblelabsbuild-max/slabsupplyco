import {getMember} from '../../../../lib/member-session';
import {publicFormBody,FormRequestError} from '../../../../lib/public-form-request';
import {normalizeReferral} from '../../../../lib/referrals';
import {quoteCardOffer} from '../../../../lib/card-offers';
import {CardOfferError} from '../../../../lib/card-offer-core';
import {bagTotals,checkoutSlugs} from '../../../../lib/bag';
import {pricingSnapshot} from '../../../../lib/card-pricing-store';
import {catalogSnapshot} from '../../../../lib/inventory-catalog';
import {inventoryDb} from '../../../../lib/inventory-db';
export async function POST(request:Request){
 try{
  const body=await publicFormBody(request,2000),code=normalizeReferral(body.code);if(!code||code.length>32)throw new CardOfferError('Enter a code to apply.');
  const selection=(await catalogSnapshot()).units,slugs=checkoutSlugs(body.slugs,selection),subtotal=bagTotals(slugs,await pricingSnapshot(),selection).memberCents,member=await getMember();
  const pending=member?(await inventoryDb()`SELECT id FROM ssc_checkouts WHERE user_id=${member.id} AND status IN ('creating','open') LIMIT 1`)[0]?.id:undefined;
  const quote=await quoteCardOffer(code,member?.id||null,subtotal,pending);if(!quote)throw new CardOfferError('This card code is not available.');
  return Response.json(quote,{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){return Response.json({message:error instanceof CardOfferError?error.message:error instanceof FormRequestError?'Use Slab Supply Co. to apply your code.':'We couldn’t check your code. Try again.'},{status:error instanceof FormRequestError?error.status:400});}
}
