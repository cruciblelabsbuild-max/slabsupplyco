// Published 2027 tour: https://collectaconusa.com/ (verified November 28, 2026).
export class TicketError extends Error {}
export const ticketEvents=[
 ['tampa','Tampa','2027-01-09','January 9–10'],['atlanta-feb','Atlanta','2027-02-20','February 20–21'],['las-vegas','Las Vegas','2027-03-20','March 20–21'],['new-orleans','New Orleans','2027-03-27','March 27–28'],['miami','Miami–Fort Lauderdale','2027-04-03','April 3–4'],['chicago-apr','Chicago','2027-04-09','April 9–11'],['fort-worth','Dallas–Fort Worth','2027-04-17','April 17–18'],['los-angeles-apr','Los Angeles','2027-04-24','April 24–25'],['san-antonio','San Antonio','2027-07-03','July 3–4'],['new-jersey-jul','New Jersey','2027-07-10','July 10–11'],['orlando','Orlando','2027-07-24','July 24–25'],['cleveland','Cleveland','2027-07-31','July 31–August 1'],['charlotte','Charlotte','2027-08-14','August 14–15'],['denver','Denver','2027-08-21','August 21–22'],['richmond','Richmond','2027-08-28','August 28–29'],['atlanta-sep','Atlanta','2027-09-11','September 11–12'],['kansas-city','Kansas City','2027-09-18','September 18–19'],['los-angeles-sep','Los Angeles','2027-09-25','September 25–26'],['chicago-oct','Chicago','2027-10-09','October 9–10'],['dallas','Dallas','2027-10-16','October 16–17'],['san-francisco','San Francisco','2027-10-23','October 23–24'],['new-jersey-nov','New Jersey','2027-11-13','November 13–14'],['houston','Houston','2027-11-20','November 20–21'],
].map(([id,city,date,dates])=>({id:`2027-${id}`,city,date,label:`${city} · ${dates}, 2027`}));
export function ticketDueOn(now=new Date()){
 const local=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(now),date=new Date(local+'T12:00:00Z');
 let days=0;while(days<2){date.setUTCDate(date.getUTCDate()+1);if(![0,6].includes(date.getUTCDay()))days++;}return date.toISOString().slice(0,10);
}
export function availableTicketEvents(now=new Date()){const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);return ticketEvents.filter(e=>e.date>=day);}
export function ticketPeriod(membership:{state:string;periodStart?:number|null;periodEnd?:number|null;subscriptionId?:string},now=Date.now()){
 const {periodStart:start,periodEnd:end,subscriptionId}=membership;
 if(membership.state!=='active-test'||!subscriptionId||!start||!end||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=end||now<start*1000||now>=end*1000)throw new TicketError('An active annual membership is required to request a ticket.');
 return {start,end,subscriptionId};
}
export const maxTicketBytes=3*1024*1024;
export function validateTicketPdf(name:string,bytes:Uint8Array){const data=Buffer.from(bytes);if(!/\.pdf$/i.test(name)||!data.length||data.length>maxTicketBytes||data.subarray(0,5).toString()!=='%PDF-'||!data.subarray(-1024).includes(Buffer.from('%%EOF'))||/\/(JavaScript|JS|OpenAction|Launch|EmbeddedFile|XFA|RichMedia|Encrypt)\b/.test(data.toString('latin1')))throw new TicketError('Upload a standard PDF ticket, up to 3 MB, without embedded scripts or attachments.');}
