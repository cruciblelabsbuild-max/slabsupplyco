import {test} from 'node:test';
import assert from 'node:assert/strict';
import {purchaseLimitMessage} from '../lib/purchase-limit-errors';
test('quota failures show actionable member copy without exposing database errors',()=>{
 assert.match(purchaseLimitMessage(Error('PURCHASE_LIMIT_REPEAT'))!,/one copy.*30 days/);
 assert.match(purchaseLimitMessage(Error('PURCHASE_LIMIT_GRAIL'))!,/one grail per monthly drop/);
 assert.match(purchaseLimitMessage(Error('PURCHASE_LIMIT_GRAIL_UNAVAILABLE'))!,/not available/);
 assert.match(purchaseLimitMessage(Error('PURCHASE_LIMIT_DEALS:5'))!,/5 member-deal cards/);
 assert.equal(purchaseLimitMessage(Error('database connection unavailable')),null);
});
