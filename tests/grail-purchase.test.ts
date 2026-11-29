import test from 'node:test';
import assert from 'node:assert/strict';
import {grailPurchaseError} from '../lib/grail-purchase';
const cards=[{slug:'inventory-grail',saleChannel:'grail' as const},{slug:'launch-card'}],start='2026-12-15T17:00:00Z';
const release={slug:'inventory-grail',startsAt:start,endsAt:null,verified:true};
test('ordinary member deals are unaffected by grail release restrictions',()=>{assert.equal(grailPurchaseError(['launch-card'],cards,[],false),null);});
test('grails fail closed without a verified release and active membership',()=>{
 assert.match(grailPurchaseError(['inventory-grail'],cards,[],true)!,/not available/);
 assert.match(grailPurchaseError(['inventory-grail'],cards,[release],false,Date.parse(start))!,/active membership/);
 assert.match(grailPurchaseError(['inventory-grail'],cards,[{...release,verified:false}],true,Date.parse(start))!,/not available/);
});
test('grails become purchasable at the exact release time and close at the end time',()=>{
 assert.ok(grailPurchaseError(['inventory-grail'],cards,[release],true,Date.parse(start)-1));
 assert.equal(grailPurchaseError(['inventory-grail'],cards,[release],true,Date.parse(start)),null);
 assert.ok(grailPurchaseError(['inventory-grail'],cards,[{...release,endsAt:start}],true,Date.parse(start)));
});
test('scheduled inventory remains gated even without the channel marker',()=>{assert.ok(grailPurchaseError(['launch-card'],cards,[{...release,slug:'launch-card'}],true,Date.parse(start)-1));});
