export const visitCookie='ssc_visit_v1';
export const visitUuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export type Attribution={source:string;medium:string;campaign:string;ad:string;adset:string;landing:string;device:string};
const dimension=(value:unknown)=>typeof value==='string'&&value.length<=120&&!/[@<>\r\n]/.test(value)?value.trim():'';
export function cleanAttribution(input:unknown):Attribution{
 const a=input&&typeof input==='object'?input as Record<string,unknown>:{};
 return {source:dimension(a.source)||'direct',medium:dimension(a.medium),campaign:dimension(a.campaign),ad:dimension(a.ad),adset:dimension(a.adset),landing:typeof a.landing==='string'&&/^\/[a-z0-9/-]*$/.test(a.landing)&&a.landing.length<=300?a.landing:'/',device:['mobile','tablet','desktop'].includes(String(a.device))?String(a.device):'unknown'};
}
// An unexpanded Meta macro is not an ad ID; retain the explicit creative tag.
function resolvedMacro(id:string|null,fallback:string|null){return id&&!/\{\{.*\}\}/.test(id)?id:fallback;}
export function landingAttribution(href:string,referrer:string,device:string):Attribution{
 const u=new URL(href),q=u.searchParams;let host='';try{host=new URL(referrer).hostname;}catch{}
 const social=/^(?:www\.|l\.|m\.|lm\.)?(?:facebook|instagram)\.com$/.test(host);
 return cleanAttribution({source:q.get('utm_source')||(q.has('fbclid')?'facebook':social?'facebook':host&&!['slabsupply.co','www.slabsupply.co','accounts.slabsupply.co'].includes(host)?host:'direct'),medium:q.get('utm_medium')||(q.has('fbclid')?'paid_social':social?'social':''),campaign:q.get('utm_campaign')||q.get('utm_id'),ad:resolvedMacro(q.get('ad_id'),q.get('utm_content')),adset:resolvedMacro(q.get('adset_id'),q.get('utm_term')),landing:u.pathname,device});
}
