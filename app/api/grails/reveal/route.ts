import {getMember} from '../../../../lib/member-session';
import {membershipForUser} from '../../../../lib/member-subscription';
import {recordGrailReveal} from '../../../../lib/grail-discovery';
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return new Response(null,{status:403});
 const member=await getMember();if(!member)return new Response(null,{status:401});
 if((await membershipForUser(member.id)).state!=='active-test')return new Response(null,{status:403});
 let body;try{const text=await request.text();if(text.length>500)throw Error();body=JSON.parse(text);if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(body.month)||typeof body.slug!=='string'||!/^[-a-z0-9]{1,100}$/.test(body.slug))throw Error();}catch{return new Response(null,{status:400});}
 try{await recordGrailReveal(member.id,body.month,body.slug);return Response.json({saved:true});}catch{return Response.json({message:'Your reveal could not be saved. Please try again.'},{status:503});}
}
