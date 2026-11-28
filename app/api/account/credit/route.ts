import {getMember} from '../../../../lib/member-session';
import {storeCreditBalance} from '../../../../lib/store-credit';
export async function GET(){const member=await getMember();if(!member)return Response.json({message:'Sign in to continue.'},{status:401});try{return Response.json({availableCents:await storeCreditBalance(member.id)},{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({message:'Credit balance is unavailable.'},{status:503});}}
