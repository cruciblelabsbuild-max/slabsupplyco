import {boundedBytes} from "./bounded-request";
import sharp from 'sharp';
import {normalized,type inferredFields} from './inventory-import-input';
type Inferred=ReturnType<typeof inferredFields>;
export type SourcedCard={sourceId:string;name:string;set:string;year:string;language:string;image:string;number:string};
const languages:Record<string,string>={English:'en',Japanese:'ja',Korean:'ko','Simplified Chinese':'zh-cn','Traditional Chinese':'zh-tw',French:'fr',German:'de',Italian:'it',Spanish:'es',Portuguese:'pt'};
const numberKey=(n:string)=>n.split('/')[0].replace(/^0+(?=\d)/,'').toLowerCase();
async function api(path:string){const r=await fetch(`https://api.tcgdex.net/v2/${path}`,{signal:AbortSignal.timeout(12000),redirect:'error',next:{revalidate:86400}});if(!r.ok)throw Error('The card image service could not find this selection. Refine the card name, number, set or language and search again.');return JSON.parse((await boundedBytes(r,2_000_000)).toString());}
export function safeSourceImage(value:string){const u=new URL(value);if(u.protocol!=='https:'||u.hostname!=='assets.tcgdex.net'||u.username||u.password||u.search||u.hash||!/^\/[a-z0-9./_-]+\/high\.webp$/i.test(u.pathname))throw Error('Unapproved card image source.');return u.toString();}
export async function sourceCards(input:Inferred,chosen?:string):Promise<SourcedCard[]>{
 const language=input.language||'English',locale=languages[language];if(!locale)throw Error('Use a supported card language.');
 const ids:string[]=[];
 if(chosen){const [code,id,...extra]=chosen.split(':');if(extra.length||code!==locale||!id||!/^[a-z0-9.-]{1,90}$/i.test(id))throw Error('Choose an image matching the card language.');ids.push(id);}
 else{
  let term=input.name.split('#')[0].split(' · ')[0].replace(/\b(?:holo|reverse|full art|1st edition)\b/ig,'').trim();
  if(input.number)term=term.replace(new RegExp('(?:^|\\s)'+input.number.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=\\s|$)','i'),' ').trim();
  if(input.set&&term.toLowerCase().endsWith(input.set.toLowerCase()))term=term.slice(0,-input.set.length).trim();if(term.length<2)throw Error('Add the Pokémon or card name.');
  const query=new URLSearchParams({name:term});const list=await api(`${locale}/cards?${query}`) as {id:string;localId:string;image?:string}[];
  if(!Array.isArray(list))throw Error('The image search is unavailable.');
  ids.push(...list.filter(c=>c.image&&(!input.number||numberKey(c.localId)===numberKey(input.number))).slice(0,16).map(c=>c.id));
 }
 const cards=await Promise.all(ids.map(async id=>{
  const card=await api(`${locale}/cards/${encodeURIComponent(id)}`) as {name:string;localId:string;image?:string;set:{id:string;name:string}};
  if(!card.image||!card.set)return null;
  const set=await api(`${locale}/sets/${encodeURIComponent(card.set.id)}`) as {name:string;releaseDate?:string};
  if(input.set&&!normalized(set.name).includes(normalized(input.set))&&!normalized(input.set).includes(normalized(set.name)))return null;
  const year=set.releaseDate?.slice(0,4)||input.year;if(!year||!/^\d{4}$/.test(year))return null;
  if(input.year&&input.year!==year)return null;
  return {sourceId:`${locale}:${id}`,name:`${card.name} #${card.localId}`,number:card.localId,set:set.name,year,language,image:safeSourceImage(`${card.image}/high.webp`)};
 }));
 return cards.filter((c):c is SourcedCard=>!!c).slice(0,8);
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
