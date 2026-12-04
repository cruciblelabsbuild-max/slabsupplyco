import {test} from 'node:test';
import assert from 'node:assert/strict';
import {homepageShelfOrder} from '../lib/homepage-shelf';

test('opening slots cover exact price boundaries without dropping or duplicating any card',()=>{
 const cards=[{slug:'low',member:99,retail:110},{slug:'hundred',member:100,retail:140},{slug:'three-hundred',member:300,retail:350},{slug:'high',member:301,retail:380}];
 const before=structuredClone(cards),order=homepageShelfOrder(cards,()=>0);
 assert.deepEqual(order.slice(0,3).map(card=>card.slug),['high','three-hundred','low']);
 assert.deepEqual([...order.map(card=>card.slug)].sort(),cards.map(card=>card.slug).sort());assert.deepEqual(cards,before);
 const second=homepageShelfOrder(cards,count=>count-1);assert.equal(second[1].slug,'hundred');
});
test('each price slot rotates only among its three strongest savings; remaining cards stay in savings order',()=>{
 const cards=[400,200,50].flatMap((member,bucket)=>[1,2,3,4].map((savings,index)=>({slug:`${bucket}-${index}`,member,retail:member+savings})));
 for(const selected of [0,1,2]){
  const order=homepageShelfOrder(cards,count=>{assert.equal(count,3);return selected;});
  assert.deepEqual(order.slice(0,3).map(card=>card.slug),[0,1,2].map(bucket=>`${bucket}-${3-selected}`));
  assert.equal(order.length,cards.length);assert.equal(new Set(order.map(card=>card.slug)).size,cards.length);
  const remainder=order.slice(3).map(card=>card.retail-card.member);assert.deepEqual(remainder,[...remainder].sort((a,b)=>b-a));
 }
});
test('empty and small price buckets adapt without gaps or omitting affordable cards',()=>{
 assert.deepEqual(homepageShelfOrder([],()=>{throw Error('No empty bucket should be sampled');}),[]);
 const one={slug:'only',member:25,retail:40};assert.deepEqual(homepageShelfOrder([one],count=>{assert.equal(count,1);return 0;}),[one]);
 const cards=[one,{slug:'mid',member:100,retail:130},{slug:'low-two',member:75,retail:90}];
 assert.deepEqual(homepageShelfOrder(cards,()=>0).map(card=>card.slug),['mid','only','low-two']);
});
