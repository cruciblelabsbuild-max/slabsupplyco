import {grailCycle,grailTimeZone} from './grail-cycle';
/** The 25th at noon in New York, including daylight-saving changes. */
export function monthlyGrailRelease(month:string){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error('Invalid release month.');
 const target=Date.parse(`${month}-25T12:00:00Z`);
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:grailTimeZone,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(new Date(target));
 const value=(key:string)=>Number(parts.find(p=>p.type===key)!.value);
 const local=Date.UTC(value('year'),value('month')-1,value('day'),value('hour'),value('minute'),value('second'));
 return new Date(target+(target-local)).toISOString();
}
export function nextMonthlyGrailRelease(now=new Date()){
 const cycle=grailCycle(now),current=monthlyGrailRelease(cycle.current);
 const month=Date.parse(current)>now.getTime()?cycle.current:cycle.next;
 return {month,startsAt:monthlyGrailRelease(month)};
}
export function countdown(startsAt:string,now:Date){
 const total=Math.max(0,Math.ceil((Date.parse(startsAt)-now.getTime())/1000));
 return {days:Math.floor(total/86400),hours:Math.floor(total%86400/3600),minutes:Math.floor(total%3600/60),seconds:total%60};
}
export function grailCalendar(month:string,startsAt=monthlyGrailRelease(month)){
 const stamp=(date:Date)=>date.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Slab Supply Co.//Grail Drops//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH','BEGIN:VEVENT',`UID:grail-${month}@slabsupply.co`,`DTSTAMP:${stamp(new Date())}`,`DTSTART:${stamp(new Date(startsAt))}`,`DTEND:${stamp(new Date(Date.parse(startsAt)+3600000))}`,'SUMMARY:Slab Supply Co. grail drop','DESCRIPTION:Your monthly grail drop. Browse the release at https://www.slabsupply.co/drops','URL:https://www.slabsupply.co/drops','BEGIN:VALARM','TRIGGER:-PT15M','ACTION:DISPLAY','DESCRIPTION:Slab Supply Co. grail drop opens in 15 minutes.','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
