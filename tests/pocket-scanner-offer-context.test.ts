import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scannerPolicyAnswers,scannerQuestion,type ScannerQuestion} from '../lib/pocket-scanner-chat-core';
import {pocketScannerResponse} from '../lib/pocket-scanner-chat';
const answers=scannerPolicyAnswers(new Date('2026-12-10T17:00:00Z'));
const q=(message:string):ScannerQuestion=>({message,history:[],surface:'home'});
const unused:typeof fetch=async()=>{throw Error('No provider call needed for a basic question.');};
test('a browser cannot claim that a membership offer was verified',()=>{
 assert.equal(scannerQuestion({message:'Any extra discounts?',offerState:'available'}).offerState,undefined);
});
test('the short discount answer reflects current server eligibility and is not followed by duplicated process copy',async()=>{
 let checked=0;
 const reply=await pocketScannerResponse(q('Any extra discounts?'),answers,{},unused,async()=>{checked++;return 'available';});
 assert.equal(checked,1);assert.match(reply.reply,/\$10/);assert.match(reply.reply,/first (?:year|paid)|first-time/i);assert.equal(reply.offerRelevant,true);
 assert.doesNotMatch(reply.reply,/join flow|eligibility checks|chat can|the application|renewal terms before payment/i);
 assert.ok(reply.reply.split(/\s+/).length<=40);
 for(const state of ['unavailable','unknown'] as const){
  const result=await pocketScannerResponse(q('Any extra discounts?'),answers,{},unused,async()=>state);
  assert.equal(result.offerRelevant,false);assert.doesNotMatch(result.reply,/\$10|SLAB10|code below/);
 }
});
test('offer checks stay out of company introductions and fail safely without inventing a discount',async()=>{
 let checked=0;
 const introduction=await pocketScannerResponse(q('What is Slab Supply?'),answers,{},unused,async()=>{checked++;return 'available';});
 assert.equal(checked,0);assert.equal(introduction.offerRelevant,false);
 const failure=await pocketScannerResponse(q('Any extra discounts?'),answers,{},unused,async()=>{throw Error('private server error');});
 assert.equal(failure.offerRelevant,false);assert.doesNotMatch(failure.reply,/\$10|private server error/);
});
test('membership price responses can reveal a checked offer while unavailable accounts keep the standard answer',async()=>{
 const available=await pocketScannerResponse(q('How much is membership?'),answers,{},unused,async()=>'available');
 assert.equal(available.offerRelevant,true);assert.match(available.reply,/\$99/);assert.match(available.reply,/\$149/);
 const unavailable=await pocketScannerResponse(q('How much is membership?'),answers,{},unused,async()=>'unavailable');
 assert.equal(unavailable.offerRelevant,false);assert.equal(unavailable.reply,available.reply);
});
