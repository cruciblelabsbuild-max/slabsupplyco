import test from 'node:test';import assert from 'node:assert/strict';import {stockAdjustmentInput} from '../lib/inventory-adjustments';import {dropState} from '../lib/grail-cycle';
test('stock changes require a bounded quantity, valid request and known action',()=>{
 const input={requestId:'11111111-1111-4111-8111-111111111111',productSlug:'launch-starters',action:'withdraw',quantity:1};assert.equal(stockAdjustmentInput.safeParse(input).success,true);
 for(const changed of [{quantity:0},{quantity:1.5},{quantity:101},{action:'sold'},{requestId:'missing'},{reason:'x'.repeat(501)}])assert.equal(stockAdjustmentInput.safeParse({...input,...changed}).success,false);
});
test('withdrawn grails remain unavailable and are never labeled sold',()=>{assert.equal(dropState('withdrawn','2026-01-15T17:00:00Z',null,new Date('2026-12-01')),'unavailable');});
