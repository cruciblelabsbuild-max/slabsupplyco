import {ensureCatalog} from '../../../../lib/inventory-catalog';
import {inventoryDb} from '../../../../lib/inventory-db';
export const runtime='nodejs';
export async function GET(_request:Request,{params}:{params:Promise<{file:string}>}){
 const {file}=await params;if(!/^[a-f0-9-]{36}\.webp$/.test(file))return new Response(null,{status:404});
 try{await ensureCatalog();const image=(await inventoryDb()`SELECT content FROM ssc_catalog_images WHERE id=${file.slice(0,-5)}::uuid AND EXISTS(SELECT 1 FROM ssc_catalog_products WHERE card->>'image'=${'/cards/uploads/'+file})`)[0];if(!image)return new Response(null,{status:404});return new Response(new Uint8Array(Buffer.from(image.content,'base64')),{headers:{'Content-Type':'image/webp','Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'}});}catch{return new Response(null,{status:503,headers:{'Cache-Control':'no-store'}});}
}
