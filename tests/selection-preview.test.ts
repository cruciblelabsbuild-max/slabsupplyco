import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {launchCards} from "../lib/launch-inventory";
import {memberSelection,inventoryUnitsFor} from "../lib/member-selection";
import {bagTotals,checkoutSlugs} from "../lib/bag";
import {safeCardSlug} from "../lib/card-intent";

test("launch listings preserve every supplied card, copy count, and the indivisible starter set",()=>{
 assert.equal(launchCards.length,23);assert.equal(memberSelection.length,27);
 assert.equal(new Set(memberSelection.map(card=>card.slug)).size,27);
 assert.equal(memberSelection.reduce((sum,card)=>sum+card.physicalCount,0),29);
 for(const key of ["tangela","psyduck","eevee","growlithe"])assert.equal(inventoryUnitsFor(`launch-${key}`).length,2);
 const trio=launchCards.find(card=>card.slug==="launch-starters")!;
 assert.equal(trio.quantity,1);assert.equal(trio.physicalCount,3);
 assert.equal(memberSelection.filter(card=>card.slug.startsWith("selection-")).length,0);
});
test("every launch card has whole-dollar eight-percent pricing rounded down, a matching sale record, narrative, and local artwork",()=>{
 for(const card of launchCards){
  assert.equal(card.member,Math.floor(Math.round(card.retail*100)*92/10000));
  assert.ok(Number.isInteger(card.member));
  assert.equal(card.retail,Math.floor(card.reference.value));assert.equal(card.reference.grade,card.grade);
  assert.equal(new URL(card.reference.url).protocol,"https:");assert.ok(card.reference.basis);
  assert.ok(card.description.split(/[.!?](?:\s|$)/).filter(Boolean).length>=3);
  assert.ok(!/illustrative|example listing|placeholder/i.test(card.description));
  assert.ok(existsSync(`public${new URL(card.image,"https://www.slabsupply.co").pathname}`));assert.equal(safeCardSlug(card.slug),card.slug);
 }
});
test("duplicate copies remain separate checkout identities while sharing one listing",()=>{
 const copies=inventoryUnitsFor("launch-tangela");assert.equal(copies.length,2);
 const slugs=copies.map(card=>card.slug);assert.deepEqual(checkoutSlugs(slugs),slugs.sort());
 const total=bagTotals(slugs);assert.equal(total.cards.length,2);assert.equal(total.memberCents,Math.round(copies[0].member*100)*2);
 assert.equal(bagTotals(["launch-starters"]).physicalCount,3);
});
