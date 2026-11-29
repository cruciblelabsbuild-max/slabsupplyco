import {test} from 'node:test';
import assert from 'node:assert/strict';
import {profitScenario,profitTotals,type ProfitCard} from '../lib/inventory-profit';
import {fullCostInput,pricingInput,pricesFromRecords} from '../lib/card-pricing';
const card:ProfitCard={slug:'one',name:'Card',grade:'CGC 7',image:'/card.webp',retailCents:25000,discountBps:500,fullCostCents:14000,quantity:2};
test('discount scenarios use checkout rounding, percentage points, quantity and losses',()=>{
 assert.deepEqual(profitScenario(card,0),{discountBps:500,currentCents:23700,saleCents:23700,currentProfitCents:9700,profitCents:9700});
 assert.equal(profitScenario(card,500).saleCents,22500);assert.equal(profitScenario(card,500).profitCents,8500);
 assert.equal(profitScenario(card,-1000).discountBps,0);assert.equal(profitScenario(card,6000).profitCents,-5300);
 assert.equal(profitTotals([card],500).profitCents,17000);assert.equal(profitTotals([card],500).currentProfitCents,19400);
 assert.equal(profitScenario({...card,retailCents:100,discountBps:0},9900).saleCents,null);assert.throws(()=>profitScenario(card,NaN));
});
test('unknown costs never create fictional profit; zero cost is explicit; sold copies do not multiply totals',()=>{
 const missing={...card,fullCostCents:null},sold={...card,quantity:0};
 assert.equal(profitScenario(missing,0).profitCents,null);assert.equal(profitScenario({...card,fullCostCents:0},0).profitCents,23700);
 const sum=profitTotals([card,missing,sold],0);assert.equal(sum.missingCosts,2);assert.equal(sum.profitCents,19400);assert.equal(sum.costCents,28000);assert.equal(sum.salesCents,94800);
});
test('private full costs validate cents, allow clearing, preserve old callers, and never enter storefront prices',()=>{
 assert.equal(fullCostInput('140.25'),14025);assert.equal(fullCostInput(''),null);assert.equal(fullCostInput('0'),0);
 for(const v of ['-1','NaN','1e3','10.123','1000001'])assert.throws(()=>fullCostInput(v));
 const input={slug:'launch-tangela',retail:'250',discount:'5',revision:0};
 assert.equal(pricingInput({...input,fullCost:'140'}).fullCostCents,14000);assert.equal(pricingInput({...input,fullCost:''}).fullCostCents,null);assert.equal(Object.hasOwn(pricingInput(input),'fullCostCents'),false);
 assert.deepEqual(pricesFromRecords([{slug:'one',retailCents:25000,discountBps:500,fullCostCents:14000,revision:1,updatedAt:null}]),{one:{retail:250,member:237}});
});

 test('aggregate contribution nets every stocked gain and loss, including duplicate copies',()=>{
 const loss={...card,fullCostCents:30000,quantity:1};
 const sum=profitTotals([card,loss],0);
 assert.equal(sum.positiveContributionCents,19400);assert.equal(sum.lossCents,-6300);assert.equal(sum.profitCents,13100);assert.equal(sum.currentSalesCents,71100);assert.equal(sum.units,3);
 assert.equal(sum.positiveContributionCents+sum.lossCents,sum.profitCents);
 });
