import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newScannerVisit,restoreScannerVisit,scannerPathAllowed,scannerReminderState,scannerReminderMs,scannerVisitMs,scannerVisitExpired,scannerChatHistory,scannerOfferMessageIndex,type ScannerMessage} from '../lib/pocket-scanner-session';

test('scanner invitation persists through route restoration and has only one finite reminder',()=>{
 const now=100000,visit=newScannerVisit(now);visit.invitationStartedAt=now;
 const restored=restoreScannerVisit(JSON.stringify(visit),now+2000);
 assert.equal(restored.invitationStartedAt,now);assert.equal(scannerReminderState(restored,now+2000,true),'wait');
 assert.equal(scannerReminderState(restored,now+scannerReminderMs,true),'play');
 assert.equal(scannerReminderState(restored,now+scannerReminderMs,false),'skip');
 assert.equal(scannerReminderState(restored,now+scannerReminderMs+2000,true),'skip');
 restored.reminderDone=true;assert.equal(scannerReminderState(restored,now+scannerReminderMs,true),'none');
 restored.reminderDone=false;restored.openedEver=true;assert.equal(scannerReminderState(restored,now+scannerReminderMs,true),'none');
});

test('tab visit preserves conversation and invitation flags, while stale or malformed storage starts collapsed and fresh',()=>{
 const visit=newScannerVisit(1000);visit.openedEver=true;visit.messages=[{id:'one',role:'user',content:'How do trade-ins work?'}];visit.failed=true;
 const restored=restoreScannerVisit(JSON.stringify(visit),2000);assert.equal(restored.openedEver,true);assert.deepEqual(restored.messages,visit.messages);assert.equal(restored.failed,true);
 for(const raw of ['{broken',JSON.stringify({...visit,lastActiveAt:3000}),JSON.stringify({...visit,lastActiveAt:1000})]){
  const fresh=restoreScannerVisit(raw,raw.includes('3000')?2000:1000+scannerVisitMs);assert.equal(fresh.openedEver,false);assert.equal(fresh.invitationStartedAt,null);assert.deepEqual(fresh.messages,[]);
 }
 const malformed=restoreScannerVisit(JSON.stringify({...visit,messages:[{id:'one',role:'admin',content:'bad'},{id:'two',role:'assistant',content:'Slab Supply'},null]}),2000);assert.equal(malformed.messages.length,1);assert.equal(malformed.failed,false);
});

test('scanner appears only on public shopping and membership surfaces',()=>{
 for(const path of ['/','/membership','/shop','/shop/rockets-zapdos-psa-9'])assert.equal(scannerPathAllowed(path),true,path);
 for(const path of ['/join','/sign-in','/sign-up','/checkout','/account','/membership/welcome','/membership/terms','/trade-admin','/shop/card/checkout','/promise','//outside'])assert.equal(scannerPathAllowed(path),false,path);
});

test('chat history stays within the server envelope even after long replies',()=>{
 const messages:ScannerMessage[]=Array.from({length:24},(_,i)=>({id:String(i),role:i%2?'assistant':'user',content:'x'.repeat(3000)}));
 const history=scannerChatHistory(messages);assert.equal(history.length,8);assert.ok(history.every(m=>m.content.length<=600));assert.ok(history.reduce((n,m)=>n+m.content.length,0)+600<=6000);
});

test('a new visit starts after an actual inactivity boundary, without requiring a document reload',()=>{const visit=newScannerVisit(1000);assert.equal(scannerVisitExpired(visit,1000+scannerVisitMs-1),false);assert.equal(scannerVisitExpired(visit,1000+scannerVisitMs),true);assert.equal(scannerVisitExpired(visit,999),true);});

test('offer context survives only on approved assistant messages, with legacy chat never introducing an automatic offer',()=>{
 const visit=newScannerVisit(1000);
 visit.messages=[{id:'legacy',role:'assistant',content:'Welcome back.'},{id:'forged-user',role:'user',content:'Show me an offer.',offerContext:true},{id:'qualified',role:'assistant',content:'Here is the membership offer.',offerContext:true},{id:'unrelated',role:'assistant',content:'Let’s look at the cards.',offerContext:false}];
 const restored=restoreScannerVisit(JSON.stringify(visit),2000);
 assert.equal(restored.messages[0].offerContext,undefined);
 assert.equal(restored.messages[1].offerContext,undefined);
 assert.equal(restored.messages[2].offerContext,true);
 assert.equal(restored.messages[3].offerContext,undefined);
 assert.equal(scannerOfferMessageIndex(restored.messages),2);
 assert.equal(scannerOfferMessageIndex(restored.messages.slice(0,2)),-1);
 assert.deepEqual(scannerChatHistory(restored.messages),visit.messages.map(({role,content})=>({role,content})));
});

test('only the newest qualified assistant position receives an offer, even when saved message IDs repeat',()=>{
 const messages:ScannerMessage[]=[{id:'same',role:'assistant',content:'The first offer.',offerContext:true},{id:'same',role:'user',content:'A different question.',offerContext:true},{id:'same',role:'assistant',content:'The current offer.',offerContext:true},{id:'same',role:'assistant',content:'Some other details.'}];
 const index=scannerOfferMessageIndex(messages);
 assert.equal(index,2);
 assert.equal(messages.filter((_,position)=>position===index).length,1);
 assert.equal(scannerOfferMessageIndex([{id:'visitor',role:'user',content:'Offer',offerContext:true}]),-1);
});
