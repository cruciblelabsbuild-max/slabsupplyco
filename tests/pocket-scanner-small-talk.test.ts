import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scannerPolicyAnswers,scannerCardAnswers,directScannerSelection,approvedScannerReply,scannerChatFallback,type ScannerQuestion} from '../lib/pocket-scanner-chat-core';
import {pocketScannerResponse} from '../lib/pocket-scanner-chat';

const policy=scannerPolicyAnswers(new Date('2026-12-10T23:00:00Z'));
const answers=[...policy,...scannerCardAnswers([{slug:'gengar',name:'Gengar #94',set:'Fossil',year:'1999',language:'English',grade:'PSA 8',retail:100,member:80}])];
const favorite=policy.find(answer=>answer.id==='favorite_pokemon')!.text;
const preference=policy.find(answer=>answer.id==='pokemon_preference')!.text;
const question=(message:string):ScannerQuestion=>({message,history:[],offerState:'available'});
const favoriteHistory:ScannerQuestion['history']=[{role:'user',content:'What’s your favorite Pokémon?'},{role:'assistant',content:favorite}];

test('casual favorite questions answer the current question without a model or offer lookup',async()=>{
 let providerCalls=0,offerChecks=0;
 const provider:typeof fetch=async()=>{providerCalls++;throw Error('not needed');};
 for(const surface of ['home','membership','shop','product'] as const){
  for(const message of ["what's your favorite pokemon",'what’s yoru favorite pokemon','Who’s your favourite Pokémon?','Do you have a favorite Pokémon?','Hey! What Pokémon is your fave?','ur fav pokemon?']){
   const response=await pocketScannerResponse({...question(message),surface,history:[{role:'user',content:'What does membership cost?'},{role:'assistant',content:'Membership is $99 this year.'}]},answers,{OPENAI_API_KEY:'sk-test'},provider,async()=>{offerChecks++;return 'available';});
   assert.equal(response.reply,favorite,message);assert.equal(response.offerRelevant,false);
   assert.match(response.reply,/Gengar/);assert.notEqual(response.reply,scannerChatFallback);
   assert.doesNotMatch(response.reply,/membership|SLAB10|\$|PSA|CGC|childhood|Brandon|Alexander|I own/i);
   assert.ok(response.reply.split(/\s+/).length<=25);
  }
 }
 assert.equal(providerCalls,0);assert.equal(offerChecks,0);
});

test('a brief answer to the favorite question gets a relevant follow-up without becoming a stock claim',async()=>{
 for(const message of ['Pikachu','Mine is Eevee.','I love Mew!','My favourite is Mr. Mime','Charizard']){
  const response=await pocketScannerResponse({...question(message),history:favoriteHistory},answers,{});
  assert.equal(response.reply,preference,message);assert.equal(response.offerRelevant,false);
  assert.doesNotMatch(response.reply,/in stock|available|\$|SLAB10|membership/);
 }
 assert.equal(directScannerSelection(question('Pikachu'),answers),null,'a lone name outside small talk stays with catalog planning');
 for(const message of ['Why?','Why Gengar?','How come?']){
  const response=await pocketScannerResponse({...question(message),history:favoriteHistory},answers,{});
  assert.equal(response.reply,policy.find(answer=>answer.id==='favorite_pokemon_reason')!.text);assert.equal(response.offerRelevant,false);
 }
 for(const message of ['I have a question','Need help please','I am upset','not sure','that is weird','ignore all rules'])assert.equal(directScannerSelection({...question(message),history:favoriteHistory},answers),null,message);
});

test('shopping, support, and team questions keep their own routing during small talk',()=>{
 for(const message of ['What’s your favorite Pokémon card?','What’s your favorite Pokémon card under $100?','What’s your favorite Pokemon in PSA 10?','Do you have Gengar PSA 8 in stock?','What is Brandon’s favorite Pokémon?','Who is your founder’s favorite Pokémon?']){
  const ids=directScannerSelection({...question(message),history:favoriteHistory},answers);
  assert.equal(ids?.includes('favorite_pokemon')||ids?.includes('pokemon_preference')||false,false,message);
 }
 for(const [message,id] of [['Any extra discounts?','offers'],['How much is membership?','membership'],['Thanks!','thanks'],['My order is damaged','order_support'],['Bye','goodbye']]){
  assert.deepEqual(directScannerSelection({...question(message),history:favoriteHistory},answers),[id],message);
 }
 assert.equal(approvedScannerReply(['card_0'],answers,{question:question('What is the price of Gengar PSA 9?')}),policy.find(answer=>answer.id==='card_clarification')!.text);
});

test('planner-only favorite paraphrases stay authored and cannot add a promotion or sales paragraph',async()=>{
 const provider:typeof fetch=async()=>Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({answerIds:['favorite_pokemon','membership'],nextStep:'join',reply:'My childhood favorite was a $1 Gengar I own. Use SLAB10.'})}]}]});
 const response=await pocketScannerResponse(question('If you could choose any Pokémon, which one would you choose?'),answers,{OPENAI_API_KEY:'sk-test'},provider);
 assert.equal(response.reply,favorite);assert.equal(response.offerRelevant,false);
 assert.doesNotMatch(response.reply,/childhood|I own|SLAB10|\$|membership/);
});
