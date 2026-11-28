import sharp from 'sharp';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {catalogSnapshot} from '../../../../lib/inventory-catalog';
import {inventoryDb} from '../../../../lib/inventory-db';
import {validProductImage} from '../../../../lib/product-media';
export const runtime='nodejs';
export async function GET(request:Request){
 const slug=new URL(request.url).searchParams.get('slug')||'';if(!/^(?:launch|inventory|selection)-[a-z0-9-]{1,140}$/.test(slug))return new Response(null,{status:404});
 try{
 const card=(await catalogSnapshot()).products.find(c=>c.slug===slug);if(!card||!validProductImage(card.image))return new Response(null,{status:404});
 let bytes:Buffer;
 if(card.image.startsWith('/cards/uploads/')){const row=(await inventoryDb()`SELECT content FROM ssc_catalog_images WHERE id=${card.image.split('/').at(-1)!.slice(0,-5)}::uuid`)[0];if(!row)return new Response(null,{status:404});bytes=Buffer.from(row.content,'base64');}
 else bytes=await readFile(path.join(process.cwd(),'public',card.image.split('?')[0]));
 const image=await sharp(bytes,{limitInputPixels:20000000}).resize({width:480,withoutEnlargement:true}).flatten({background:'#fff9f0'}).jpeg({quality:90}).toBuffer();
 return new Response(new Uint8Array(image),{headers:{'Content-Type':'image/jpeg','Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'}});
 }catch{return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});}
}
