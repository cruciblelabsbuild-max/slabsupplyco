import {parseMembershipPlan} from '../../../../lib/membership-plan';
import {MembershipOfferError,membershipOfferErrorBody} from '../../../../lib/membership-campaign-core';
import {scannerOfferAvailability,validatedScannerMembershipQuote} from '../../../../lib/membership-campaign';
import {quoteCardOffer} from '../../../../lib/card-offers';
import {bagTotals,checkoutSlugs} from '../../../../lib/bag';
import {pricingSnapshot} from '../../../../lib/card-pricing-store';
import {catalogSnapshot} from '../../../../lib/inventory-catalog';
import {CardOfferError} from '../../../../lib/card-offer-core';
import {getMember} from '../../../../lib/member-session';
import {validatedReferral,normalizeReferral} from '../../../../lib/referrals';
import {inventoryDb} from '../../../../lib/inventory-db';
import {isAffiliateCode} from '../../../../lib/affiliate-input';
import {membershipQuote} from '../../../../lib/checkout-presentation';
import {publicFormBody,FormRequestError} from '../../../../lib/public-form-request';
export const maxDuration=60;
export async function GET(){try{return Response.json(await scannerOfferAvailability(await getMember()),{headers:{'Cache-Control':'private, no-store'}});}catch{return Response.json({available:false},{status:503,headers:{'Cache-Control':'private, no-store'}});}}
export async function POST(request:Request){
 try{
  const body=await publicFormBody(request,2000),value=normalizeReferral(body.code);
  if(!value||value.length>32)return Response.json({message:'Enter a code to apply.'},{status:400});
  const plan=body.plan===undefined?'annual':parseMembershipPlan(body.plan);
  if(!plan)return Response.json({message:'Choose Annual or Monthly membership.'},{status:400});
  const member=await getMember();
  if(value==='SLAB10'&&plan==='monthly')return Response.json({message:'This code applies to Annual membership.',...membershipQuote(0,Date.now(),plan)},{status:400,headers:{'Cache-Control':'private, no-store'}});
  if(value==='SLAB10')return Response.json(await validatedScannerMembershipQuote(member?.id||null),{headers:{'Cache-Control':'private, no-store'}});
  const selection=(await catalogSnapshot()).units,slugs=body.slugs?checkoutSlugs(body.slugs,selection):[],subtotal=slugs.length?bagTotals(slugs,await pricingSnapshot(),selection).memberCents:0;
  const pending=member?(await inventoryDb()`SELECT id FROM ssc_checkouts WHERE user_id=${member.id} AND status IN ('creating','open') LIMIT 1`)[0]?.id:undefined;
  const cardOffer=await quoteCardOffer(value,member?.id||null,subtotal,pending);
  if(cardOffer)return Response.json({...membershipQuote(0,Date.now(),plan),...cardOffer},{headers:{'Cache-Control':'private, no-store'}});
  const code=await validatedReferral(value,member?.id||'guest-offer-preview');
  if(plan==='monthly')return Response.json({message:'This code applies to Annual membership.',...membershipQuote(0,Date.now(),plan)},{status:400,headers:{'Cache-Control':'private, no-store'}});
  const row=code&&isAffiliateCode(code)?(await inventoryDb()`SELECT discount_cents FROM ssc_affiliate_codes WHERE code=${code} AND active`)[0]:null;
  return Response.json({code,...membershipQuote(Number(row?.discount_cents||0),Date.now(),plan)},{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){if(error instanceof MembershipOfferError)return Response.json(membershipOfferErrorBody(error),{status:error.status,headers:{'Cache-Control':'private, no-store'}});return Response.json({message:error instanceof CardOfferError?error.message:error instanceof FormRequestError?'Use Slab Supply Co. to apply your code.':error instanceof Error&&/referral|code|discount/i.test(error.message)?'This code is not available.':'We couldn’t check your code. Try again.'},{status:error instanceof FormRequestError?error.status:400});}
}
