import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scannerPolicyAnswers,directScannerAnswer,scannerOfferReply,scannerOfferRelevant} from '../lib/pocket-scanner-chat-core';

test('chat quotes both approved billing plans from the shared live offer and expires both introductory rates',()=>{
 const before=scannerPolicyAnswers(new Date('2026-12-31T23:00:00Z'));
 const answer=directScannerAnswer({message:'How much is monthly membership?',history:[]},before)!;
 assert.match(answer,/Annual is \$99 for your first year, then \$149\/year/);
 assert.match(answer,/Monthly is \$15\.99 for your first month, then \$19\.99\/month/);
 assert.match(answer,/December 31, 2026/);assert.match(answer,/Card purchases are separate/);
 assert.ok(answer.split(/\s+/).length<=40);
 const after=scannerPolicyAnswers(new Date('2027-01-01T05:00:00Z'));
 const standard=directScannerAnswer({message:'What is the monthly cost?',history:[]},after)!;
 assert.match(standard,/Annual is \$149\.99\/year/);assert.match(standard,/Monthly is \$19\.99\/month/);
 assert.doesNotMatch(standard,/\$99|\$15\.99|Introductory rates|December 31/);
});

test('chat renewal and signup facts describe plan-specific billing while preserving the annual ticket for both',()=>{
 const answers=scannerPolicyAnswers(new Date('2026-12-17T00:00:00Z'));
 const text=(id:string)=>answers.find(answer=>answer.id===id)!.text;
 assert.match(text('renewal'),/Annual renews at \$149\/year; Monthly at \$19\.99\/month/);
 assert.match(text('renewal'),/Existing members keep their agreed rate/);
 assert.match(text('signup'),/selected plan’s price/);
 assert.match(text('tickets'),/one Collect-A-Con general-admission ticket each membership year/);
 assert.match(scannerOfferReply('available'),/first year of Annual membership/);
 const pricing=answers.find(answer=>answer.id==='member_pricing')!;
 assert.equal(scannerOfferRelevant(['member_pricing'],pricing.text,{message:'How do member prices work?',history:[],offerState:'available'},answers),false);
});
