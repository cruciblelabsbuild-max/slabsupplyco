import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scannerPolicyAnswers,scannerCardAnswers,scannerOfferRelevant,type ScannerQuestion,type ScannerMessage} from '../lib/pocket-scanner-chat-core';
import {scannerPricingExplanationQuestion} from '../lib/pocket-scanner-intents';
import {pocketScannerResponse} from '../lib/pocket-scanner-chat';
import {scannerOfferMessageIndex,restoreScannerVisit,newScannerVisit,type ScannerMessage as StoredScannerMessage} from '../lib/pocket-scanner-session';

const policy=scannerPolicyAnswers(new Date('2026-12-16T17:00:00Z'));
const answers=[...policy,...scannerCardAnswers([{slug:'gengar',name:'Gengar #94',set:'Fossil',year:'1999',language:'English',grade:'PSA 8',retail:100,member:80}])];
const pricing=()=>policy.find(answer=>answer.id==='member_pricing')!.text;
const question=(message:string,history:ScannerMessage[]=[],surface:ScannerQuestion['surface']='shop'):ScannerQuestion=>({message,history,surface});
const starter='How do member prices work?';

for(const surface of ['home','membership','shop','product'] as const){
 test(`${surface}: the member-price starter explains card pricing without a provider or offer check`,async()=>{
  let providerCalls=0,offerChecks=0;
  const provider:typeof fetch=async()=>{providerCalls++;return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'{"answerIds":["offers"],"nextStep":"none"}'}]}]});};
  const previous:ScannerMessage[]=[{role:'user',content:'What is Slab Supply?'},{role:'assistant',content:policy.find(answer=>answer.id==='overview')!.text}];
  for(const history of [[],previous]){
   const response=await pocketScannerResponse(question(starter,history,surface),answers,{OPENAI_API_KEY:'sk-test'},provider,async()=>{offerChecks++;return 'available';});
   assert.equal(response.reply,pricing());assert.equal(response.offerRelevant,false);
   assert.doesNotMatch(response.reply,/SLAB10|\$10|\$99|\$149|code below|extra discount/i);
   assert.match(response.reply,/member price|member pricing/i);
   assert.ok(response.reply.split(/\s+/).length<=40);
  }
  assert.equal(providerCalls,0);assert.equal(offerChecks,0);
 });
}

test('pricing-explanation paraphrases stay explanatory when the model is unavailable',async()=>{
 let providerCalls=0,offerChecks=0;
 const unavailable:typeof fetch=async()=>{providerCalls++;throw Error('unavailable');};
 for(const message of ['How does member pricing work?','Can you explain member prices?','What are member prices?','How do your member prices work?','How do member card prices work?','Explain member card pricing','How do card prices work for members?']){
  assert.equal(scannerPricingExplanationQuestion(message),true,message);
  const response=await pocketScannerResponse(question(message),answers,{OPENAI_API_KEY:'sk-test'},unavailable,async()=>{offerChecks++;return 'available';});
  assert.equal(response.reply,pricing(),message);assert.equal(response.offerRelevant,false);
 }
 assert.equal(providerCalls,0);assert.equal(offerChecks,0);
});

test('a wrong membership or offer selection cannot reveal a coupon for a pricing explanation',()=>{
 const q={...question(starter),offerState:'available' as const};
 for(const ids of [['membership'],['offers'],['member_pricing','membership'],['member_pricing','offers']]){
  const reply=ids.includes('offers')?'Yes—there’s an extra $10 off your first year for first-time paid members. You’ll find the code below.':policy.find(answer=>answer.id==='membership')!.text;
  assert.equal(scannerOfferRelevant(ids,reply,q,answers),false,ids.join(','));
 }
});

test('an explicit coupon request after the explanation and an actual membership-fee question retain offer handling',async()=>{
 const history:ScannerMessage[]=[{role:'user',content:starter},{role:'assistant',content:pricing()}];
 let checks=0;
 for(const message of ['Any extra discounts?','How much is membership?']){
  assert.equal(scannerPricingExplanationQuestion(message),false,message);
  const response=await pocketScannerResponse(question(message,history),answers,{},undefined,async()=>{checks++;return 'available';});
  assert.equal(response.offerRelevant,true,message);
  if(message.startsWith('Any'))assert.match(response.reply,/\$10/);
  else{assert.match(response.reply,/\$99/);assert.match(response.reply,/\$149\/year/);}
 }
 assert.equal(checks,2);
});

test('specific-card prices and real membership charges are not explanatory starter intents',()=>{
 for(const message of ['What is the member price of Gengar PSA 8?','How much is Gengar?','How much is membership?','What does the annual membership cost?','Do you have a coupon?'])assert.equal(scannerPricingExplanationQuestion(message),false,message);
});

test('cached mistaken pricing offers are omitted while an earlier legitimate offer stays anchored',()=>{
 const messages:StoredScannerMessage[]=[
  {id:'u-legit',role:'user',content:'Any extra discounts?'},
  {id:'a-legit',role:'assistant',content:'Here is the membership offer.',offerContext:true},
  {id:'u-pricing',role:'user',content:starter},
  {id:'a-pricing',role:'assistant',content:'It is $99 for the first year.',offerContext:true},
 ];
 assert.equal(scannerOfferMessageIndex(messages),1);
 assert.equal(scannerOfferMessageIndex(messages.slice(2)),-1);
 const restored=restoreScannerVisit(JSON.stringify({...newScannerVisit(1000),messages}),2000);
 assert.equal(scannerOfferMessageIndex(restored.messages),1);
 const later=[...messages,{id:'u-new',role:'user' as const,content:'Do you have a coupon?'},{id:'a-new',role:'assistant' as const,content:'Here is a valid offer.',offerContext:true}];
 assert.equal(scannerOfferMessageIndex(later),5);
});


test('a follow-up after the pricing explanation advances without an automatic offer',async()=>{
 const history:ScannerMessage[]=[{role:'user',content:starter},{role:'assistant',content:pricing()}];
 const response=await pocketScannerResponse(question('what else?',history),answers,{});
 assert.ok(response.reply.startsWith(policy.find(answer=>answer.id==='cards')!.text));
 assert.notEqual(response.reply,pricing());assert.equal(response.offerRelevant,false);
 for(const message of ['How do member prices work? Any extra discounts?','How does member pricing work? Do you have a coupon?'])assert.equal(scannerPricingExplanationQuestion(message),false,message);
});
