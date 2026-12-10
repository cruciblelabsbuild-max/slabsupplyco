export const scannerVisitMs=30*60*1000;
export const scannerReminderMs=7400;
export type ScannerMessage={id:string;role:'user'|'assistant';content:string};
export type ScannerVisit={lastActiveAt:number;invitationStartedAt:number|null;reminderDone:boolean;openedEver:boolean;messages:ScannerMessage[];failed:boolean};
export function scannerVisitExpired(visit:Pick<ScannerVisit,'lastActiveAt'>,now:number){return now<visit.lastActiveAt||now-visit.lastActiveAt>=scannerVisitMs;}
export function newScannerVisit(now:number):ScannerVisit{return {lastActiveAt:now,invitationStartedAt:null,reminderDone:false,openedEver:false,messages:[],failed:false};}
export function restoreScannerVisit(raw:string|null,now:number):ScannerVisit{
 try{
  const saved=JSON.parse(raw||'null');
  if(!saved||!Number.isFinite(saved.lastActiveAt)||scannerVisitExpired(saved,now))return newScannerVisit(now);
  const messages=Array.isArray(saved.messages)?saved.messages.filter((m:ScannerMessage)=>m&&typeof m.id==='string'&&m.id.length<=80&&(m.role==='user'||m.role==='assistant')&&typeof m.content==='string'&&m.content.length>0&&m.content.length<=3000).slice(-24):[];
  return {lastActiveAt:now,invitationStartedAt:Number.isFinite(saved.invitationStartedAt)&&saved.invitationStartedAt<=now?saved.invitationStartedAt:null,reminderDone:saved.reminderDone===true,openedEver:saved.openedEver===true,messages,failed:saved.failed===true&&messages.at(-1)?.role==='user'};
 }catch{return newScannerVisit(now);}
}
/** The reminder is finite: a hidden or heavily delayed tab does not replay it later. */
export function scannerReminderState(visit:ScannerVisit,now:number,visible:boolean):'none'|'wait'|'play'|'skip'{
 if(visit.openedEver||visit.reminderDone||visit.invitationStartedAt===null)return 'none';
 const remaining=visit.invitationStartedAt+scannerReminderMs-now;
 if(remaining>0)return 'wait';
 return visible&&remaining>=-1500?'play':'skip';
}
export function scannerPathAllowed(path:string){return path==='/'||path==='/membership'||path==='/shop'||/^\/shop\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path);}

/** Bound the optional context independently of the current 600-character question. */
export function scannerChatHistory(messages:ScannerMessage[]){return messages.slice(-8).map(({role,content})=>({role,content:content.slice(0,600)}));}
