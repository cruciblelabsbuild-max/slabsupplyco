import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cardUrl,cardUrlSlug,resolveCardAddress} from '../lib/card-url';
import {launchCards} from '../lib/launch-inventory';
import {memberSelection} from '../lib/member-selection';
import {emailDestination} from '../lib/email/links';
import {validUsage} from '../lib/analytics-core';

test('public card addresses describe the exact edition and grade without inventory IDs',()=>{
 const card={name:'Rocket’s Zapdos #15/132 · 1st Edition Holo',set:'Gym Challenge',year:'2000',language:'English',grade:'PSA 9'};
 assert.equal(cardUrl(card),'/shop/rockets-zapdos-15-132-1st-edition-holo-gym-challenge-2000-english-psa-9');
 assert.notEqual(cardUrlSlug(card),cardUrlSlug({...card,grade:'PSA 10'}));
 assert.notEqual(cardUrlSlug(card),cardUrlSlug({...card,language:'Japanese'}));
 assert.equal(cardUrlSlug({...card,name:'Pokémon & Friends'}).startsWith('pokemon-and-friends-'),true);
});
test('all launch addresses are unique and legacy links and duplicate units resolve to the same listing',()=>{
 assert.equal(new Set(launchCards.map(cardUrlSlug)).size,launchCards.length);
 for(const card of memberSelection){
  const canonical=resolveCardAddress(memberSelection,cardUrlSlug(card));
  const legacy=resolveCardAddress(memberSelection,card.slug);
  assert.ok(canonical);assert.ok(legacy);
  assert.equal(canonical.productSlug,legacy.productSlug);
  assert.equal(cardUrl(canonical),cardUrl(legacy));
 }
 assert.equal(resolveCardAddress(memberSelection,'unknown-card'),undefined);
});
test('newly uploaded cards get readable addresses and resolve without exposing UUIDs',()=>{
 const card={slug:'inventory-1234',name:'Pikachu #088',set:'SVP Black Star Promos',year:'2024',language:'English',grade:'PSA 10'};
 assert.equal(cardUrl(card).includes('inventory-'),false);
 assert.equal(resolveCardAddress([card],cardUrlSlug(card)),card);
 assert.equal(resolveCardAddress([card],card.slug),card);
});
test('clean product links work in email destinations and view tracking, unsafe paths remain rejected',()=>{
 const path=cardUrl(launchCards[0]);
 assert.equal(emailDestination(path),path);
 assert.equal(validUsage({session:'c610bf1a-e19c-4a99-ae04-89ce86843501',event:'page_view',path}),true);
 for(const path of ['//evil.example','/shop/../account','/shop/a?redirect=https://evil.example','/shop/a/b']){
  assert.equal(emailDestination(path),null);
  assert.equal(validUsage({session:'c610bf1a-e19c-4a99-ae04-89ce86843501',event:'page_view',path}),false);
 }
});
