import test from 'node:test';
import assert from 'node:assert/strict';
import {accountEntryDestination} from '../lib/account-entry';
test('paid and complimentary members return to account without resuming a bag or membership checkout',()=>{
 assert.equal(accountEntryDestination('active-test'),'/account');
 assert.equal(new URL(accountEntryDestination('active-test')!,'https://www.slabsupply.co').search,'');
});
test('a missing membership allows enrollment without an automatic payment-resume instruction',()=>{
 const destination=accountEntryDestination('none');
 assert.equal(destination,'/join');
 assert.equal(new URL(destination!,'https://www.slabsupply.co').searchParams.has('checkout'),false);
});
test('failed and unrecognized membership checks neither enroll nor grant member access',()=>{
 for(const state of ['unavailable','', 'active','unknown'])assert.equal(accountEntryDestination(state),null);
});
