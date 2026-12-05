export const dayMs=86400000;
export function analyticsRange(start?:string|null,end?:string|null,now=new Date()){
 const today=now.toISOString().slice(0,10),last=end||today;
 const valid=(day:string)=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day;
 if(!valid(last))throw Error("Choose valid dates.");
 const first=start||new Date(Date.parse(last)-29*dayMs).toISOString().slice(0,10);
 if(!valid(first)||first>last||last>today||Date.parse(last)-Date.parse(first)>365*dayMs)throw Error("Choose a date range of up to one year, ending today or earlier.");
 const from=Date.parse(first),to=Date.parse(last)+dayMs,previousFrom=from-(to-from);
 return {start:first,end:last,from,to,previousFrom,days:(to-from)/dayMs};
}
export type AnalyticsRange=ReturnType<typeof analyticsRange>;
export type AnalyticsSale={id:string;at:number;creditCents?:number;cardCents:number;membershipCents:number;refundCents:number;userId:string;items:{slug:string;name:string;cents:number}[]};
export function summarizeSales(sales:AnalyticsSale[],from:number,to:number){
 const rows=sales.filter(s=>s.at>=from&&s.at<to),cardCents=rows.reduce((n,s)=>n+s.cardCents,0),membershipCents=rows.reduce((n,s)=>n+s.membershipCents,0),refundCents=rows.reduce((n,s)=>n+s.refundCents,0),orders=rows.filter(s=>s.items.length>0);
 const creditCents=rows.reduce((n,s)=>n+(s.creditCents||0),0);
 return {cardCents,membershipCents,refundCents,creditCents,netCents:cardCents+membershipCents-refundCents-creditCents,orders:orders.length,units:orders.reduce((n,s)=>n+s.items.length,0),averageOrderCents:orders.length?Math.round(cardCents/orders.length):0,buyers:new Set(orders.map(s=>s.userId)).size,newMembers:new Set(rows.filter(s=>s.membershipCents>0&&!s.id.startsWith("renewal:")).map(s=>s.userId)).size};
}
export function changeLabel(current:number,previous:number){if(previous===0)return current===0?"No change":"Up vs prior period";const percent=(current-previous)/Math.abs(previous)*100;return `${percent>0?"+":""}${percent.toFixed(1)}% vs prior period`;}
export const usageEvents=new Set(["page_view","bag_add","signup_start","auth_complete","auth_required","heartbeat","membership_details_view","membership_summary_view","membership_cta_click"]);
export function validUsage(body:Record<string,unknown>){
 const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
 if(['membership_details_view','membership_summary_view','membership_cta_click'].includes(String(body.event))&&body.intent!=='membership')return false;
 if(body.event==='membership_details_view'&&!['/','/membership'].includes(String(body.path)))return false;
 if(body.event==='membership_summary_view'&&!['/join','/checkout'].includes(String(body.path)))return false;
 if(body.intent!==undefined&&!['','membership','cards','browse'].includes(String(body.intent)))return false;
 if(typeof body.session!=="string"||!uuid.test(body.session)||typeof body.event!=="string"||!usageEvents.has(body.event)||typeof body.path!=="string"||body.path.length>300)return false;
 if(!/^\/(?:$|shop(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?$|drops$|trade-ins$|join$|checkout$|membership(?:\/welcome)?$|promise$|sign-in$|sign-up$|account(?:\/(?:profile|orders))?$)/.test(body.path))return false;
 return body.event!=="bag_add"||typeof body.slug==="string"&&/^(?:launch|inventory|selection)-[a-z0-9-]{1,140}$/.test(body.slug);
}

/** An order must contain every sold unit exactly once, not merely a matching card name. */
export function matchesInventoryOrder(items:string[],soldUnits:string[]){
 return items.length>0&&items.length===soldUnits.length&&new Set(items).size===items.length&&new Set(soldUnits).size===soldUnits.length&&items.every(slug=>soldUnits.includes(slug));
}
