import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readInventorySheet,parseCsv,importRows,inferredFields} from '../lib/inventory-import-input';
import {existingCardMatches} from '../lib/inventory-import-store';
import {launchCards,type LaunchCard} from '../lib/launch-inventory';
import {productIdentity} from '../lib/inventory-catalog';
import {sourceCards,safeSourceImage} from '../lib/inventory-sourcing';
import {bagTotals,checkoutSlugs,normalizeBag} from '../lib/bag';
import {bagCheckoutParams} from '../lib/bag-checkout';
import {validProductImage} from '../lib/product-media';
const raw=(name:string,grade='PSA 10')=>({name,grader:'',grade,quantity:'1',set:'',year:'',language:'',retail:'',discount:'8',variant:''});
test('CSV and common spreadsheet columns preserve quoted names and separate grader/grade',()=>{
 const rows=importRows(parseCsv('Name,Grader,Grade,Quantity,Price,Language\r\n"Pikachu, promo",PSA,10,2,"$1,250",JP\r\n'));
 assert.equal(importRows([['Card','Card Number','Grade'],['Pikachu','058/102','PSA 10']])[0].name,'Pikachu #058/102');
 assert.equal(rows[0].name,'Pikachu, promo');const f=inferredFields(rows[0]);assert.equal(f.grade,'PSA 10');assert.equal(f.language,'Japanese');assert.equal(f.quantity,2);assert.equal(f.retail,1250);
 assert.throws(()=>parseCsv('Card,Grade\n"unclosed,PSA 10'));assert.throws(()=>importRows([['Other'],['Pikachu']]));
 for(const quantity of ['0','-1','1.5','101'])assert.throws(()=>inferredFields({...raw('Pikachu'),quantity}));
});
test('imperfect descriptions match existing names while grading, languages and variants stay separate',()=>{
 assert.equal(existingCardMatches(raw('2019 Snorlak holo Double Blaze 76 holo PSA 10'),launchCards)[0]?.slug,'launch-snorlax');
 assert.equal(existingCardMatches(raw('SV Era Starters – Sequential Set (#050–052)'),launchCards)[0]?.slug,'launch-starters');
 const target=raw('Dark Gyarados #8/82 · Unlimited','PSA 8');assert.equal(existingCardMatches(target,launchCards).length,0);
 assert.equal(existingCardMatches({...raw('Erika’s Tangela #743'),language:'English'},launchCards).length,0);
 assert.equal(existingCardMatches(raw('Team Rocket’s Mewtwo ex #237','CGC Gem Mint 10'),launchCards).length,0);
 assert.equal(existingCardMatches(raw('Team Rocket’s Mewtwo ex #237','CGC Pristine 10'),launchCards)[0]?.slug,'launch-rocket-mewtwo');
});
test('catalog identity distinguishes exact edition, grading and language, not casing/spacing',()=>{
 const card=launchCards[0];assert.equal(productIdentity(card),productIdentity({...card,name:card.name.toUpperCase()+'  '}));
 for(const change of [{grade:'PSA 9'},{language:'English'},{name:card.name+' · 1st Edition'},{physicalCount:1}])assert.notEqual(productIdentity(card),productIdentity({...card,...change}));
});
test('runtime catalog units are payable and priced canonically without being compiled into the bundle',()=>{
 const card:LaunchCard={...launchCards[0],slug:'inventory-11111111-1111-4111-8111-111111111111',physicalCount:1,quantity:1,retail:100,member:92,image:'/cards/uploads/11111111-1111-4111-8111-111111111111.webp'};
 const units=[{...card,productSlug:card.slug},{...card,productSlug:card.slug,slug:'inventory-22222222-2222-4222-8222-222222222222'}];
 assert.deepEqual(normalizeBag(units.map(c=>c.slug),units),units.map(c=>c.slug));assert.throws(()=>checkoutSlugs(['inventory-not-a-listed-sku'],units));
 const prices={[card.slug]:{retail:120,member:110}},totals=bagTotals(units.map(c=>c.slug),prices,units);assert.equal(totals.memberCents,22000);assert.equal(totals.physicalCount,2);
 const params=bagCheckoutParams({slugs:units.map(c=>c.slug),membership:false,priceId:'',origin:'https://www.slabsupply.co',userId:'user_Test',customerId:'cus_Test',reservationId:'test',expiresAt:2000000000,prices,selection:units});assert.equal(params.metadata?.card_cents,'22000');assert.equal(params.line_items?.length,2);
 assert.equal(validProductImage(card.image),true);assert.equal(validProductImage('https://attacker.example/photo.webp'),false);assert.equal(validProductImage('/cards/uploads/../../secret.webp'),false);
});
test('automatic photos cannot fetch arbitrary URLs or accept another language as a selected match',async()=>{
 for(const url of ['http://assets.tcgdex.net/en/a/high.webp','https://assets.tcgdex.net.attacker.test/en/a/high.webp','https://localhost/high.webp','https://assets.tcgdex.net/en/a/high.webp?url=secret'])assert.throws(()=>safeSourceImage(url));
 await assert.rejects(sourceCards(inferredFields({...raw('Pikachu #58'),language:'Japanese'}),'en:base1-58'),/matching the card language/);
});

test('Excel workbook uploads produce the same interpreted card rows as CSV',async()=>{
 const file=await readFile(new URL('./fixtures/inventory-import.xlsx',import.meta.url));
 const fields=await readInventorySheet('Inventory.xlsx',file);
 assert.equal(fields.length,1);const card=inferredFields(fields[0]);
 assert.equal(card.language,'Japanese');assert.equal(card.grade,'PSA 10');assert.equal(card.quantity,2);assert.equal(card.retail,120);
 await assert.rejects(readInventorySheet('Inventory.xlsx',new Uint8Array([1,2,3])));
});
