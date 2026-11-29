import {test} from 'node:test';
import assert from 'node:assert/strict';
import {affiliateMutation,isAffiliateCode} from '../lib/affiliate-input';
test('affiliate codes have a separate namespace and validated commission/payment inputs',()=>{
 assert.equal(isAffiliateCode('SLAB-123456ABCDEF'),false);assert.equal(isAffiliateCode('JAMIE-2026'),true);assert.equal(isAffiliateCode('A'),false);assert.equal(isAffiliateCode('CODE<script>'),false);
 const base={action:'create',name:'Jamie',email:'',commissionCents:3000,code:' jamie-2026 ',label:'Launch'};
 const parsed=affiliateMutation.parse(base);assert.equal('code' in parsed?parsed.code:'','JAMIE-2026');
 for(const patch of [{commissionCents:0},{commissionCents:1.2},{commissionCents:-100},{email:'invalid'},{code:'SLAB-123456ABCDEF'},{name:''}])assert.equal(affiliateMutation.safeParse({...base,...patch}).success,false);
 assert.equal(affiliateMutation.safeParse({action:'payment',id:'wrong',requestId:'wrong',amountCents:3000,reference:'',paidOn:'2099-01-01'}).success,false);
});
