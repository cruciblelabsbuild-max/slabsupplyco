import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PriceConfirmationGate} from '../lib/price-confirmation-gate';
import type {PriceCheckOffer} from '../lib/price-check-core';
const offer:PriceCheckOffer={slug:'this-card',originalCents:10000,discountCents:500,finalCents:9500,retailCents:12000,expiresAt:'2030-01-01T00:00:00Z'};
const amounts={memberCents:9500,savingsCents:2500};

test('all six approval, price commit and origin callback orders consume once, including early frames',()=>{
 const orders=[['approval','commit','origin'],['approval','origin','commit'],['commit','approval','origin'],['commit','origin','approval'],['origin','approval','commit'],['origin','commit','approval']] as const;
 for(const order of orders){
  const gate=new PriceConfirmationGate('this-card'),consumed:PriceCheckOffer[]=[];
  assert.equal(gate.consume(),null);
  for(const action of order){
   if(action==='approval')gate.approve(offer);else if(action==='commit')gate.commit(amounts);else gate.origin(true);
   const ready=gate.consume();if(ready)consumed.push(ready);
  }
  assert.deepEqual(consumed,[offer],order.join(' → '));assert.equal(gate.pending,false);assert.equal(gate.consume(),null);
  gate.commit(amounts);gate.origin(true);assert.equal(gate.consume(),null);
 }
});

test('held and temporary null price commits retain a fresh approval until matching amounts commit',()=>{
 const gate=new PriceConfirmationGate('this-card');gate.approve(offer);gate.origin(true);gate.commit(null);
 assert.equal(gate.consume(),null);assert.equal(gate.pending,true);
 gate.commit({memberCents:10000,savingsCents:2000});assert.equal(gate.consume(),null);assert.equal(gate.pending,true);
 gate.commit(null);assert.equal(gate.consume(),null);assert.equal(gate.pending,true);
 gate.commit(amounts);assert.deepEqual(gate.consume(),offer);assert.equal(gate.pending,false);
});

test('a missing or mismatched origin and savings commit never consumes approval early',()=>{
 const gate=new PriceConfirmationGate('this-card');gate.approve(offer);gate.commit(amounts);gate.origin(false);
 assert.equal(gate.consume(),null);assert.equal(gate.pending,true);
 gate.origin(true);gate.commit({...amounts,savingsCents:2499});assert.equal(gate.consume(),null);assert.equal(gate.pending,true);
 gate.commit(amounts);assert.deepEqual(gate.consume(),offer);assert.equal(gate.consume(),null);
});

test('saved price hydration and repeated commits do not create a fresh animation signal',()=>{
 const gate=new PriceConfirmationGate('this-card');gate.commit(amounts);gate.origin(true);
 for(let i=0;i<3;i++){assert.equal(gate.consume(),null);assert.equal(gate.pending,false);gate.commit(amounts);}
 gate.approve(offer);assert.deepEqual(gate.consume(),offer);assert.equal(gate.consume(),null);
});

test('explicit clearing or another product cannot replay a stale approval',()=>{
 const gate=new PriceConfirmationGate('this-card');gate.approve(offer);gate.commit(amounts);gate.origin(true);gate.clear();
 assert.equal(gate.pending,false);assert.equal(gate.consume(),null);
 gate.commit(amounts);gate.origin(true);assert.equal(gate.consume(),null);
 gate.approve(offer);gate.approve({...offer,slug:'another-card'});assert.equal(gate.pending,false);assert.equal(gate.consume(),null);
 gate.approve(offer);assert.equal(gate.consume(),null);gate.commit(amounts);gate.origin(true);assert.deepEqual(gate.consume(),offer);
});
