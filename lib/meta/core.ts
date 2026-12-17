import {isMembershipMetadata,parseMembershipPlan} from '../membership-plan';
export const analyticsExclusionCookie='ssc_analytics_excluded';
export const adsOptOutCookie='ssc_ads_opt_out';
export const productionHosts=new Set(['www.slabsupply.co','slabsupply.co']);
export const metaEventNames=new Set(['PageView','ViewContent','AddToCart','InitiateCheckout','Purchase','CompleteRegistration']);
export type MetaEvent={name:string;data:Record<string,unknown>;id?:string};
export function excludedProfile(user:{privateMetadata:Record<string,unknown>;primaryEmailAddressId:string|null;emailAddresses:{id:string;emailAddress:string;verification?:{status:string}|null}[]}|null){
 if(!user)return false;
 if(user.privateMetadata.tradeAdmin===true||user.privateMetadata.analyticsExcluded===true)return true;
 const email=user.emailAddresses.find(e=>e.id===user.primaryEmailAddressId&&e.verification?.status==='verified')?.emailAddress.toLowerCase();
 return email==='jonathan.br.garcia@gmail.com'||email==='cruciblelabs.build@gmail.com';
}
export function metaPageAllowed(href:string){
 let url:URL;try{url=new URL(href);}catch{return false;}
 if(!productionHosts.has(url.hostname)||url.protocol!=='https:')return false;
 if(!/^\/(?:$|shop(?:\/[a-z0-9-]+)?$|drops$|trade-ins$|membership$|join$|checkout$|promise$|help$)/.test(url.pathname))return false;
 if(url.hash&&!/^#(?:top|membership|sample-shelf|start-trade|interests)$/.test(url.hash))return false;
 const allowed=new Set(['utm_source','utm_medium','utm_campaign','utm_content','utm_term','utm_id','fbclid','ref','card','bag','next','checkout','identity','ssc_qa','ad_id','adset_id','offer','plan']);
 return [...url.searchParams].every(([key,value])=>allowed.has(key)&&(key!=='offer'||value==='SLAB10')&&(key!=='plan'||parseMembershipPlan(value)!==null)&&value.length<=300&&!/[@\r\n]/.test(value));
}
export function privacyBlocked(headers:Pick<Headers,'get'>){return headers.get('dnt')==='1'||headers.get('sec-gpc')==='1';}
export function cookiePresent(cookie:string,name:string){return cookie.split(';').some(part=>part.trim()===`${name}=1`);}
export function purchaseDetails(session:{id:string;livemode:boolean;created:number;status:string|null;payment_status:string;currency:string|null;amount_total:number|null;client_reference_id:string|null;metadata:Record<string,string>|null},userId:string,now=Date.now()){
 const m=session.metadata;
 if(!session.livemode||session.status!=='complete'||session.payment_status!=='paid'||session.currency!=='usd'||!Number.isSafeInteger(session.amount_total)||!session.amount_total||session.amount_total<0||session.client_reference_id!==userId||m?.clerk_user_id!==userId||m.phase!=='live'||session.created*1000>now||now-session.created*1000>86400000)return null;
 if(!['membership-v2','bag-order-v2','card-order-v1'].includes(m.kind||'')&&!isMembershipMetadata(m))return null;
 return {value:session.amount_total/100,currency:'USD',content_type:'product',membership:isMembershipMetadata(m)};
}
