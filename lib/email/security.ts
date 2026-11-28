import {createHmac,timingSafeEqual} from 'node:crypto';
function equal(a:string,b:string){const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
function tokenSecret(){const secret=process.env.EMAIL_UNSUBSCRIBE_SECRET;if(!secret||secret.length<32)throw Error('Email preference signing is not configured.');return secret;}
export type UnsubscribeTopic='grails'|'referrals'|'member_deals';
export function unsubscribeToken(userId:string,topic:UnsubscribeTopic='grails'){const encoded=Buffer.from(userId).toString('base64url');const signature=createHmac('sha256',tokenSecret()).update(topic+':'+encoded).digest('base64url');return topic==='grails'?`${encoded}.${signature}`:`${encoded}.${topic}.${signature}`;}
export function tokenPreference(token:string){const parts=token.split('.');const topic=parts.length===2?'grails':parts.length===3?parts[1]:'';if(!['grails','referrals','member_deals'].includes(topic)||!parts[0])throw Error('Invalid preference link.');const userId=Buffer.from(parts[0],'base64url').toString();if(!userId||!equal(unsubscribeToken(userId,topic as UnsubscribeTopic),token))throw Error('Invalid preference link.');return {userId,topic:topic as UnsubscribeTopic};}
export function tokenOwner(token:string){return tokenPreference(token).userId;}
export function verifyResendWebhook(body:string,headers:Headers,secret:string,now=Date.now()){
 const id=headers.get('svix-id'),timestamp=headers.get('svix-timestamp'),signatures=headers.get('svix-signature');
 if(!id||!timestamp||!signatures||!/^\d+$/.test(timestamp)||Math.abs(now/1000-Number(timestamp))>300)throw Error('Invalid webhook.');
 const expected=createHmac('sha256',Buffer.from(secret.replace(/^whsec_/,''),'base64')).update(`${id}.${timestamp}.${body}`).digest('base64');
 if(!signatures.split(' ').some(s=>s.startsWith('v1,')&&equal(s.slice(3),expected)))throw Error('Invalid webhook.');
 return {id,event:JSON.parse(body) as {type:string;created_at:string;data:{email_id:string;to?:string[]}}};
}
export function sendingAllowed(env:Record<string,string|undefined>=process.env){return env.EMAIL_SENDING_ENABLED==='true'&&env.VERCEL_ENV==='production'&&!!env.RESEND_API_KEY;}
