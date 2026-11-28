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
export function collectorNarrative(card:{name:string;set:string;year:string;language:string;grade:string}){
 const name=card.name.split(' #')[0];
 const openings=[`Some cards earn a place on the shelf because you keep coming back to them. ${name} is an invitation to slow down and take another look.`,`A collection feels most like yours when there is a story behind each choice. ${name} gives us a good place to start.`,`Finding room for another card is part of the pleasure of collecting. We like giving ${name} a moment of its own on the shelf.`];
 const index=[...card.name].reduce((n,c)=>n+c.charCodeAt(0),0)%openings.length;
 return `${openings[index]} This ${card.language} selection comes from ${card.set} (${card.year}), bringing a particular chapter of the hobby into the collection. We selected the ${card.grade} grade for a shelf built around personal favorites and the joy of finding a card you want to keep. The best reason to make room for it is the connection you find for yourself.`;
}
