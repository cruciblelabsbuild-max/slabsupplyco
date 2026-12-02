import {NextResponse} from 'next/server';
import {ensureAnalytics} from '../../../../lib/analytics-store';
import {inventoryDb} from '../../../../lib/inventory-db';
import {measurementQaCookie,measurementQaFlag,tokenHash} from '../../../../lib/measurement-qa';
import {analyticsExclusionCookie} from '../../../../lib/meta/core';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const u=new URL(request.url),token=u.searchParams.get('token')||'';
 if(u.searchParams.get('end')==='1'){const response=NextResponse.redirect(new URL('/',u.origin),303);response.cookies.set(measurementQaCookie,'',{maxAge:0,path:'/'});response.cookies.set(measurementQaFlag,'',{maxAge:0,path:'/'});response.headers.set('Cache-Control','no-store');return response;}
 if(!/^[a-f0-9]{64}$/.test(token))return new Response('Invalid verification link.',{status:400});
 await ensureAnalytics();const rows=await inventoryDb()`UPDATE ssc_measurement_qa_runs SET started_at=now() WHERE token_hash=${tokenHash(token)} AND expires_at>now() AND started_at IS NULL RETURNING id::text`;
 if(!rows[0])return new Response('This verification link has expired or was already used.',{status:400});
 const target=new URL('/',u.origin);for(const key of ['utm_source','utm_medium','utm_campaign','utm_content','utm_term']){const value=u.searchParams.get(key)||'';if(value.length<=120&&!/[@<>\r\n]/.test(value))target.searchParams.set(key,value);}
 const response=NextResponse.redirect(target,303);
 response.cookies.set(measurementQaCookie,token,{secure:true,httpOnly:true,sameSite:'lax',path:'/',maxAge:7200});
 response.cookies.set(measurementQaFlag,String(rows[0].id),{secure:true,sameSite:'lax',path:'/',maxAge:7200});
 response.cookies.set(analyticsExclusionCookie,'1',{secure:true,sameSite:'lax',path:'/',maxAge:31536000});
 response.headers.set('Cache-Control','no-store');response.headers.set('Referrer-Policy','no-referrer');return response;
}
