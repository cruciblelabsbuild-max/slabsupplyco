import {test} from 'node:test';
import assert from 'node:assert/strict';
import {productRemovedFromSale} from '../lib/product-visibility';
const units=[{slug:'one',productSlug:'card'},{slug:'two',productSlug:'card'}];
test('withdrawing all stock hides the listing, mixed sold and withdrawn copies also hide',()=>{
 assert.equal(productRemovedFromSale('card',units,[{slug:'one',status:'withdrawn',inAnotherBag:false},{slug:'two',status:'withdrawn',inAnotherBag:false}]),true);
 assert.equal(productRemovedFromSale('card',units,[{slug:'one',status:'sold',inAnotherBag:false},{slug:'two',status:'withdrawn',inAnotherBag:false}]),true);
});
test('remaining or restored copies keep the listing visible and missing availability never implies withdrawal',()=>{
 for(const status of ['available','reserved'] as const)assert.equal(productRemovedFromSale('card',units,[{slug:'one',status:'withdrawn',inAnotherBag:false},{slug:'two',status,inAnotherBag:false}]),false);
 assert.equal(productRemovedFromSale('card',units,[{slug:'one',status:'withdrawn',inAnotherBag:false}]),false);
 assert.equal(productRemovedFromSale('card',[],[]),false);
 assert.equal(productRemovedFromSale('card',units,[{slug:'other',status:'withdrawn',inAnotherBag:false}]),false);
});
test('sold history stays available and is not treated as an administrative withdrawal',()=>{
 assert.equal(productRemovedFromSale('card',units,units.map(unit=>({slug:unit.slug,status:'sold',inAnotherBag:false}))),false);
});
