import {test} from 'node:test';
import assert from 'node:assert/strict';
import {membershipValue,membershipDealOrder} from '../lib/membership-showcase-value';
test('gross membership value adds the rounded displayed lines, without subtracting membership',()=>{
 assert.deepEqual(membershipValue({retail:1208,member:996},{retail:99,member:81}),{grailSavings:212,dealSavings:18,ticketValue:39,total:269});
 const first=membershipValue({retail:100.49,member:90},{retail:25.49,member:20});assert.equal(first.total,10+5+39);assert.equal(first.total,first.grailSavings+first.dealSavings+first.ticketValue);
 const next=membershipValue({retail:100.49,member:90},{retail:50.99,member:20});assert.equal(next.total,10+31+39);
 assert.deepEqual(membershipValue(null,null),{grailSavings:0,dealSavings:0,ticketValue:39,total:39});assert.equal(membershipValue({retail:20,member:25},null).grailSavings,0);
});
test('prefer in-stock Mewtwo 151, then another Mewtwo, without losing deals or changing input order',()=>{
 const cards=[{name:'Pikachu'},{name:'Team Rocket’s Mewtwo ex #237'},{name:'Mewtwo ex #151'},{name:'Eevee'}];
 assert.deepEqual(membershipDealOrder(cards).map(c=>c.name),['Mewtwo ex #151','Pikachu','Team Rocket’s Mewtwo ex #237','Eevee']);assert.equal(cards[0].name,'Pikachu');assert.equal(membershipDealOrder(cards.slice(0,2))[0].name,cards[1].name);assert.deepEqual(membershipDealOrder([]),[]);
});

test('shared benefit estimate adds one eligible trade uplift and sorts by dollar savings',async()=>{
 const {membershipBenefitValue,sortMemberDealsBySavings}=await import('../lib/membership-showcase-value');
 const grail={retail:1208,member:996},deal={retail:768,member:614};
 assert.deepEqual(membershipBenefitValue(grail,deal),{grailSavings:212,dealSavings:154,ticketValue:39,additionalCredit:60,total:465});
 assert.equal(membershipBenefitValue(grail,deal,0).total,405);
 assert.equal(membershipBenefitValue(null,null,300).total,99);
 assert.equal(membershipBenefitValue(null,null,10000).additionalCredit,200);
 assert.equal(membershipBenefitValue(null,null,NaN).additionalCredit,0);
 const cards=[{slug:'percent',retail:20,member:10},{slug:'dollars',retail:768,member:614},{slug:'loss',retail:10,member:20}];
 assert.deepEqual(sortMemberDealsBySavings(cards).map(c=>c.slug),['dollars','percent','loss']);assert.equal(cards[0].slug,'percent');
 const rounded=membershipBenefitValue({retail:100.49,member:90},{retail:25.49,member:20},305);
 assert.equal(rounded.total,10+5+61+39);
});
