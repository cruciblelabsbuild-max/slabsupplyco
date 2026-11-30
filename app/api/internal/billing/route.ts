import {recoverConversions} from "../../../../lib/meta/server";
import {timingSafeEqual} from 'node:crypto';
import {recoverBillingEvents} from '../../../../lib/billing-events';
export const maxDuration=300;
export async function GET(request:Request){const expected=`Bearer ${process.env.CRON_SECRET||''}`,actual=request.headers.get('authorization')||'';if(!process.env.CRON_SECRET||Buffer.byteLength(expected)!==Buffer.byteLength(actual)||!timingSafeEqual(Buffer.from(expected),Buffer.from(actual)))return Response.json({message:'Unauthorized.'},{status:401});try{await recoverBillingEvents();await recoverConversions();return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({message:'Billing recovery requires retry.'},{status:503});}}
