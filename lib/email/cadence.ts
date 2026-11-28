export type MemberCampaign='referral_reminder'|'member_deal_feature';
const day=86400000;
function addMonths(anchor:number,months:number){const date=new Date(anchor),year=date.getUTCFullYear(),month=date.getUTCMonth()+months,last=new Date(Date.UTC(year,month+1,0)).getUTCDate();return Date.UTC(year,month,Math.min(date.getUTCDate(),last),date.getUTCHours(),date.getUTCMinutes(),date.getUTCSeconds(),date.getUTCMilliseconds());}
/** Only the current occurrence is eligible. Missed periods never create a catch-up blast. */
export function campaignOccurrence(type:MemberCampaign,joinedAt:string,startedAt:string,now=Date.now()){
 const joined=Date.parse(joinedAt),started=Date.parse(startedAt);if(!Number.isFinite(joined)||!Number.isFinite(started)||now<joined)return null;
 const first=joined+(type==='referral_reminder'?7:3)*day;
 let due:number;
 if(type==='member_deal_feature')due=first+Math.floor((now-first)/(7*day))*7*day;
 else{const a=new Date(first),n=new Date(now);let months=(n.getUTCFullYear()-a.getUTCFullYear())*12+n.getUTCMonth()-a.getUTCMonth();due=addMonths(first,months);if(due>now)due=addMonths(first,--months);}
 if(due<first||due<started||due>now||now-due>=day)return null;
 return {dueAt:new Date(due).toISOString(),expiresAt:new Date(due+day).toISOString()};
}
export function campaignWeek(now:number){const date=new Date(now);date.setUTCHours(0,0,0,0);date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);return date.toISOString().slice(0,10);}
