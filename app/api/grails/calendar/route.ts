import {grailCalendar} from '../../../../lib/grail-release';
import {confirmedGrailDrop} from '../../../../lib/grail-data';
export async function GET(request:Request){
 const month=new URL(request.url).searchParams.get('month')||'';
 if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))return new Response(null,{status:400});
 let start:string|undefined;try{const drop=await confirmedGrailDrop(month);if(drop?.month===month&&!drop.preview_only&&drop.starts_at)start=drop.starts_at;}catch{return new Response('The calendar is unavailable. Please try again.',{status:503});}
 return new Response(grailCalendar(month,start),{headers:{'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':`attachment; filename="slab-supply-grail-${month}.ics"`,'Cache-Control':'no-store'}});
}
