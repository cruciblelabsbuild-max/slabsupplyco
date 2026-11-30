import {currentUser} from '@clerk/nextjs/server';
import {metaEnabled,metaPixelId} from '../../../../lib/meta/config';
import {analyticsExclusionCookie,adsOptOutCookie,cookiePresent,privacyBlocked,excludedProfile} from '../../../../lib/meta/core';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const headers={'Cache-Control':'no-store'};
 try{
  if(!metaEnabled())return Response.json({enabled:false,pixelId:null},{headers});
  const cookie=request.headers.get('cookie')||'';
  const excluded=privacyBlocked(request.headers)||cookiePresent(cookie,analyticsExclusionCookie)||cookiePresent(cookie,adsOptOutCookie)||excludedProfile(await currentUser());
  return Response.json({enabled:metaEnabled()&&!excluded,excluded,pixelId:metaEnabled()&&!excluded?metaPixelId:null},{headers});
 }catch{return Response.json({enabled:false,pixelId:null},{status:503,headers});}
}
