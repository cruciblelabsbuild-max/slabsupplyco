import {canonicalSet,sameSet,sourceNameTerm,matchesSourceName} from './inventory-match';
import {boundedBytes} from "./bounded-request";
import sharp from 'sharp';
import {type inferredFields} from './inventory-import-input';
type Inferred=ReturnType<typeof inferredFields>;
export type SourcedCard={sourceId:string;name:string;set:string;year:string;language:string;image:string;number:string;yearProvided?:boolean;requiresConfirmation?:boolean};
const languages:Record<string,string>={English:'en',Japanese:'ja',Korean:'ko','Simplified Chinese':'zh-cn','Traditional Chinese':'zh-tw',French:'fr',German:'de',Italian:'it',Spanish:'es',Portuguese:'pt'};
const numberKey=(n:string)=>n.split('/')[0].replace(/^0+(?=\d)/,'').toLowerCase();
async function api(path:string){const r=await fetch(`https://api.tcgdex.net/v2/${path}`,{signal:AbortSignal.timeout(12000),redirect:'error',next:{revalidate:86400}});if(!r.ok)throw Error('The card image service could not find this selection. Refine the card name, number, set or language and search again.');return JSON.parse((await boundedBytes(r,2_000_000)).toString());}
export function safeSourceImage(value:string){
 const u=new URL(value),tcgdex=u.hostname==='assets.tcgdex.net'&&/^\/[a-z0-9./_-]+\/high\.webp$/i.test(u.pathname),pokemonTcg=u.hostname==='images.pokemontcg.io'&&/^\/[a-z0-9.-]{1,40}\/[a-z0-9-]{1,12}_hires\.png$/i.test(u.pathname);
 if(u.protocol!=='https:'||!tcgdex&&!pokemonTcg||u.username||u.password||u.search||u.hash)throw Error('Unapproved card image source.');return u.toString();
}
async function availableImage(url:string){try{const response=await fetch(safeSourceImage(url),{method:'HEAD',signal:AbortSignal.timeout(6000),redirect:'error',next:{revalidate:3600}});return response.ok&&/^image\/(png|jpeg|webp)(?:;|$)/i.test(response.headers.get('content-type')||'');}catch{return false;}}
type ImageSet={id:string;name:string};
async function loadImageSets():Promise<ImageSet[]>{
 const response=await fetch('https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/sets/en.json',{signal:AbortSignal.timeout(10000),redirect:'error',next:{revalidate:86400}});
 if(!response.ok)throw Error('The alternate image service is unavailable.');
 const rows=JSON.parse((await boundedBytes(response,2_000_000)).toString());
 if(!Array.isArray(rows))throw Error('The alternate image service is unavailable.');
 return rows.filter((s):s is ImageSet=>typeof s?.id==='string'&&typeof s?.name==='string'&&/^[a-z0-9.-]{1,40}$/i.test(s.id));
}
async function cardImage(locale:string,card:{image?:string;localId:string},set:SourceSet,imageSets:()=>Promise<ImageSet[]>){
 if(card.image){const url=safeSourceImage(`${card.image}/high.webp`);if(await availableImage(url))return url;}
 if(locale!=='en')return null;
 const sets=await imageSets().catch(()=>[]),matches=sets.filter(candidate=>canonicalSet(candidate.name)===canonicalSet(set.name));
 if(matches.length!==1)return null;
 const number=/^\d+$/.test(card.localId)?String(Number(card.localId)):card.localId;if(!/^[a-z0-9-]{1,12}$/i.test(number))return null;
 const url=safeSourceImage(`https://images.pokemontcg.io/${matches[0].id}/${number}_hires.png`);
 return await availableImage(url)?url:null;
}
type CardBrief={id:string;name:string;localId:string;image?:string};
type SourceSet={id:string;name:string;releaseDate?:string;cards?:CardBrief[]};
export async function sourceCards(input:Inferred,chosen?:string):Promise<SourcedCard[]>{
 const language=input.language||'English',locale=languages[language];if(!locale)throw Error('Use a supported card language.');
 const term=sourceNameTerm(input.name,input.number,input.set);if(term.length<2)throw Error('Add the Pokémon or card name.');
 let imageIndex:Promise<ImageSet[]>|undefined;const imageSets=()=>imageIndex||=(loadImageSets());
 const sets=new Map<string,Promise<SourceSet>>();
 const loadSet=(id:string)=>{let result=sets.get(id);if(!result){result=api(`${locale}/sets/${encodeURIComponent(id)}`) as Promise<SourceSet>;sets.set(id,result);}return result;};
 let ids:string[]=[];
 if(chosen){const [code,id,...extra]=chosen.split(':');if(extra.length||code!==locale||!id||!/^[a-z0-9.-]{1,90}$/i.test(id))throw Error('Choose an image matching the card language.');ids=[id];}
 else{
  let candidates:CardBrief[];
  if(input.set){
   const index=await api(`${locale}/sets`) as SourceSet[];if(!Array.isArray(index))throw Error('The image search is unavailable.');
   const matches=index.filter(set=>sameSet(input.set,set.name,set.id));
   if(!matches.length)return [];
   if(matches.length>8)throw Error('Several sets match. Add the expansion name or set code.');
   const results=await Promise.allSettled(matches.map(set=>loadSet(set.id)));
   const found=results.filter((r):r is PromiseFulfilledResult<SourceSet>=>r.status==='fulfilled');
   if(!found.length)throw Error('The card image service is temporarily unavailable. Try finding this card again.');
   candidates=found.flatMap(r=>r.value.cards||[]).filter(card=>matchesSourceName(card.name,term));
  }else{
   candidates=await api(`${locale}/cards?${new URLSearchParams({name:term.toLowerCase()})}`) as CardBrief[];
   if(!Array.isArray(candidates))throw Error('The image search is unavailable.');
   if(input.year){
    const byYear=await api(`${locale}/sets?${new URLSearchParams({releaseDate:input.year})}`) as SourceSet[];
    if(!Array.isArray(byYear))throw Error('The image search is unavailable.');
    candidates=candidates.filter(card=>byYear.some(set=>card.id.startsWith(set.id+'-')));
   }
  }
  // Apply all supplied identity constraints before limiting image lookups.
  ids=[...new Set(candidates.filter(c=>!input.number||numberKey(c.localId)===numberKey(input.number)).map(c=>c.id))].slice(0,24);
 }
 const results=await Promise.allSettled(ids.map(async id=>{
  const card=await api(`${locale}/cards/${encodeURIComponent(id)}`) as {name:string;localId:string;image?:string;releaseDate?:string;set:{id:string;name:string}};
  if(!card.set||!matchesSourceName(card.name,term)||input.number&&numberKey(card.localId)!==numberKey(input.number))return null;
  const set=await loadSet(card.set.id);
  if(input.set&&!sameSet(input.set,set.name,card.set.id))return null;
  // Promo sets span several years; a set's launch date does not date every promo.
  const promo=/promo/i.test(set.name),officialYear=card.releaseDate?.slice(0,4)||(!promo?set.releaseDate?.slice(0,4):undefined);
  const year=officialYear||input.year||set.releaseDate?.slice(0,4);
  if(!year||!/^\d{4}$/.test(year)||input.year&&officialYear&&input.year!==officialYear)return null;
  const image=await cardImage(locale,card,set,imageSets);if(!image)return null;
  return {sourceId:`${locale}:${id}`,name:`${card.name} #${card.localId}`,number:card.localId,set:set.name,year,language,image,...(promo?{yearProvided:!officialYear&&!!input.year,requiresConfirmation:!input.number}:{})} satisfies SourcedCard;
 }));
 const cards=results.flatMap(result=>result.status==='fulfilled'&&result.value?[result.value]:[]);
 if(ids.length&&results.every(result=>result.status==='rejected'))throw Error('The card image service is temporarily unavailable. Try finding this card again.');
 return cards.slice(0,8);
}
export async function sourcePhoto(url:string){
 const r=await fetch(safeSourceImage(url),{signal:AbortSignal.timeout(15000),redirect:'error'});if(!r.ok)throw Error('A high-resolution photo could not be downloaded.');
 const reader=r.body?.getReader();if(!reader)throw Error('The photo is unavailable.');let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>5*1024*1024)throw Error('The source photo is too large.');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const bytes=Buffer.concat(chunks),image=sharp(bytes,{limitInputPixels:16_000_000,animated:false});const meta=await image.metadata();
 if(!['png','jpeg','webp'].includes(meta.format||'')||!meta.width||!meta.height||meta.width<500||meta.height<700||meta.width/meta.height<.55||meta.width/meta.height>.85)throw Error('The available photo does not meet the storefront’s resolution and full-card requirements. Refine the image match.');
 return (await image.rotate().resize({width:1000,withoutEnlargement:true}).webp({quality:95}).toBuffer()).toString('base64');
}
export const collectorCopyInstruction = 'Write in direct, specific collector language. Explain why the card is compelling through its Pokémon, artwork, set, era, grade, scarcity, collector demand, or member price. Never use “shelf” as a metaphor or refer to building, filling, displaying, or making room on a shelf.';
// All automatic listing copy follows this instruction. Use confirmed metadata;
// scarcity, population, demand and artwork details are never guessed.
export function collectorNarrative(card:{name:string;set:string;year:string;language:string;grade:string}){
 const name=card.name.split(' #')[0];
 const character=[
  ['Mewtwo','Mewtwo brings the intensity and mystery of one of Pokémon’s original legendary characters.'],
  ['Charizard','Charizard connects a favorite from the original starter line with the visual identity of this release.'],
  ['Eevee','Eevee’s appeal begins with the original Pokémon, before any of its many evolutions.'],
  ['Pikachu','Pikachu offers a familiar point of connection across Pokémon’s different eras and languages.'],
  ['Snorlax','Snorlax has remained a recognizable favorite since Pokémon’s first generation.'],
  ['Lugia','Lugia connects this selection to the mystery and adventure of the Johto era.'],
  ['Gyarados','Gyarados brings the dramatic contrast between an unassuming beginning and a powerful final evolution.'],
 ].find(([pokemon])=>name.toLowerCase().includes(pokemon.toLowerCase()))?.[1]||`${name} gives collectors a distinct connection to ${card.set} and its place in the hobby.`;
 const narrative=`${character} This ${card.language} ${card.name} comes from ${card.set} (${card.year}), making its release and version part of the appeal. The ${card.grade} grade identifies the particular version offered, so collectors can choose the condition designation that suits their collection. Member pricing adds value to that choice, with the listed card, edition and grade verified before purchase.`;
 if(/\bshelf\b/i.test(narrative))throw Error('Refine the card details before preparing collector copy.');
 return narrative;
}
