import {getMember} from '../../../../lib/member-session';
import {emailPreferences,setEmailPreference,type EmailTopic} from '../../../../lib/email/store';
const headers={'Cache-Control':'private, no-store'};
export async function GET(){const member=await getMember();if(!member)return new Response(null,{status:401});return Response.json(await emailPreferences(member.id),{headers});}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return new Response(null,{status:403});const member=await getMember();if(!member)return new Response(null,{status:401});
 let body;try{body=await request.json();}catch{return new Response(null,{status:400});}if(!body||typeof body!=='object'||Array.isArray(body))return new Response(null,{status:400});
 const changes=body as Record<string,unknown>;const keys=Object.keys(changes);if(!keys.length||keys.some(key=>!['grails','referrals','member_deals'].includes(key)||typeof changes[key]!=='boolean'))return new Response(null,{status:400});
 for(const key of keys)await setEmailPreference(member.id,changes[key] as boolean,key as EmailTopic);return Response.json({saved:true,...await emailPreferences(member.id)},{headers});
}
