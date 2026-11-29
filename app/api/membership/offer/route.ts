import {getMember} from '../../../../lib/member-session';
import {validatedReferral,normalizeReferral} from '../../../../lib/referrals';
import {inventoryDb} from '../../../../lib/inventory-db';
import {isAffiliateCode} from '../../../../lib/affiliate-input';
import {membershipQuote} from '../../../../lib/checkout-presentation';
import {publicFormBody,FormRequestError} from '../../../../lib/public-form-request';
export async function POST(request:Request){
 try{
  const body=await publicFormBody(request,512),value=normalizeReferral(body.code);
  if(!value||value.length>32)return Response.json({message:'Enter a code to apply.'},{status:400});
  const member=await getMember(),code=await validatedReferral(value,member?.id||'guest-offer-preview');
  const row=code&&isAffiliateCode(code)?(await inventoryDb()`SELECT discount_cents FROM ssc_affiliate_codes WHERE code=${code} AND active`)[0]:null;
  return Response.json({code,...membershipQuote(Number(row?.discount_cents||0))},{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){return Response.json({message:error instanceof FormRequestError?'Use Slab Supply Co. to apply your code.':error instanceof Error&&/referral|code|discount/i.test(error.message)?'This code is not available.':'We couldn’t check your code. Try again.'},{status:error instanceof FormRequestError?error.status:400});}
}
