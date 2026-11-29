import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inferredFields,importRows,parseCsv} from '../lib/inventory-import-input';
import {sameSet} from '../lib/inventory-match';
import {sourceCards} from '../lib/inventory-sourcing';
const row=()=>inferredFields(importRows(parseCsv('Card,Grade,Qty,Language,Set,Year,Retail,Discount,Variant\nPIkachu,PSA 10,1,English,SV Promo,2023,,8,\n'))[0]);
test('common promo abbreviations match only the correct set family',()=>{
 for(const alias of ['SV Promo','SVP','Scarlet & Violet Promo','SV Black Star Promos'])assert.equal(sameSet(alias,'SVP Black Star Promos','svp'),true);
 assert.equal(sameSet('SV Promo','Scarlet & Violet','sv01'),false);
 assert.equal(sameSet('SV Promo','SWSH Black Star Promos','swshp'),false);
 assert.equal(sameSet('SV Promo','SM Black Star Promos','smp'),false);
 assert.equal(sameSet('SWSH Promo','SWSH Black Star Promos','swshp'),true);
});
test('spreadsheet constraints narrow the set before card limits and retain candidates when retail is blank',async()=>{
 const original=globalThis.fetch,calls:string[]=[];
 globalThis.fetch=async(url)=>{if(new URL(String(url)).hostname==='assets.tcgdex.net')return new Response(null,{headers:{'content-type':'image/webp'}});const path=new URL(String(url)).pathname;calls.push(path);
  if(path.endsWith('/sets'))return Response.json([{id:'basep',name:'Wizards Black Star Promos'},{id:'sv01',name:'Scarlet & Violet'},{id:'svp',name:'SVP Black Star Promos'}]);
  if(path.endsWith('/sets/svp'))return Response.json({id:'svp',name:'SVP Black Star Promos',releaseDate:'2023-03-31',cards:[{id:'svp-027',name:'Pikachu',localId:'027',image:'https://assets.tcgdex.net/en/sv/svp/027'},{id:'svp-088',name:'Pikachu',localId:'088',image:'https://assets.tcgdex.net/en/sv/svp/088'}]});
  const number=path.endsWith('027')?'027':'088';return Response.json({name:'Pikachu',localId:number,image:`https://assets.tcgdex.net/en/sv/svp/${number}`,set:{id:'svp',name:'SVP Black Star Promos'}});
 };
 try{
  const input=row();assert.equal(input.retail,null);const cards=await sourceCards(input);assert.equal(cards.length,2);assert.deepEqual(cards.map(c=>c.sourceId),['en:svp-027','en:svp-088']);assert.ok(cards.every(c=>c.requiresConfirmation&&c.yearProvided));
  assert.equal(calls.filter(c=>c.endsWith('/sets/svp')).length,1);assert.equal(calls.some(c=>c.endsWith('/sets/basep')||c.endsWith('/sets/sv01')),false);
  assert.equal((await sourceCards(input,'en:svp-027'))[0].sourceId,'en:svp-027');
  assert.equal((await sourceCards({...input,name:'Pikachu #027',number:'027'},'en:svp-088')).length,0);
 }finally{globalThis.fetch=original;}
});
test('one unavailable candidate does not discard successful matches',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async(url)=>{if(new URL(String(url)).hostname==='assets.tcgdex.net')return new Response(null,{headers:{'content-type':'image/webp'}});const path=new URL(String(url)).pathname;
  if(path.endsWith('/sets'))return Response.json([{id:'svp',name:'SVP Black Star Promos'}]);
  if(path.endsWith('/sets/svp'))return Response.json({id:'svp',name:'SVP Black Star Promos',releaseDate:'2023-03-31',cards:['027','088'].map(n=>({id:'svp-'+n,name:'Pikachu',localId:n,image:'https://assets.tcgdex.net/en/sv/svp/'+n}))});
  if(path.endsWith('088'))return new Response(null,{status:503});
  return Response.json({name:'Pikachu',localId:'027',image:'https://assets.tcgdex.net/en/sv/svp/027',set:{id:'svp',name:'SVP Black Star Promos'}});
 };
 try{assert.equal((await sourceCards(row()))[0].sourceId,'en:svp-027');}finally{globalThis.fetch=original;}
});
test('high-resolution English artwork is available when the primary image service has no image',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async(url)=>{
  const u=new URL(String(url));if(u.hostname==='images.pokemontcg.io')return new Response(null,{headers:{'content-type':'image/png'}});
  if(u.hostname==='raw.githubusercontent.com')return Response.json([{id:'svp',name:'Scarlet & Violet Black Star Promos'}]);
  if(u.pathname.endsWith('/sets'))return Response.json([{id:'svp',name:'SVP Black Star Promos'}]);
  if(u.pathname.endsWith('/sets/svp'))return Response.json({id:'svp',name:'SVP Black Star Promos',releaseDate:'2023-03-31',abbreviation:{official:'SVP'},cards:[{id:'svp-085',name:'Pikachu with Grey Felt Hat',localId:'085'}]});
  return Response.json({name:'Pikachu with Grey Felt Hat',localId:'085',set:{id:'svp',name:'SVP Black Star Promos'}});
 };
 try{
  const cards=await sourceCards({...row(),year:'2024'});assert.equal(cards.length,1);assert.equal(cards[0].image,'https://images.pokemontcg.io/svp/85_hires.png');assert.equal(cards[0].year,'2024');assert.equal(cards[0].yearProvided,true);
 }finally{globalThis.fetch=original;}
});
test('alternate photos permit only the high-resolution card endpoint',async()=>{
 const {safeSourceImage}=await import('../lib/inventory-sourcing');
 assert.equal(safeSourceImage('https://images.pokemontcg.io/svp/85_hires.png'),'https://images.pokemontcg.io/svp/85_hires.png');
 for(const url of ['http://images.pokemontcg.io/svp/85_hires.png','https://images.pokemontcg.io.attacker.test/svp/85_hires.png','https://images.pokemontcg.io/svp/85.png','https://images.pokemontcg.io/svp/85_hires.png?url=secret'])assert.throws(()=>safeSourceImage(url));
});
