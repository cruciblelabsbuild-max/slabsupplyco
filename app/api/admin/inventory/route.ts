import {tradeActor} from '../../../../lib/trades/access';
import {catalogSnapshot} from '../../../../lib/inventory-catalog';
import {createImport,recentImports} from '../../../../lib/inventory-import-store';
import {readInventorySheet} from '../../../../lib/inventory-import-input';
import {boundedBytes} from '../../../../lib/bounded-request';
import {inventoryDb} from '../../../../lib/inventory-db';
export const runtime='nodejs';
export const maxDuration=60;
const headers={'Cache-Control':'no-store'};
export async function GET(){
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});
 try{const catalog=await catalogSnapshot();const stock=await inventoryDb()`SELECT u.product_slug,count(*) FILTER(WHERE i.status='available')::int AS available,count(*) FILTER(WHERE i.status='reserved')::int AS reserved,count(*) FILTER(WHERE i.status='sold')::int AS sold FROM ssc_catalog_units u JOIN ssc_inventory i ON i.slug=u.slug GROUP BY u.product_slug`;return Response.json({products:catalog.products,stock,imports:await recentImports()},{headers});}catch{return Response.json({message:'Inventory could not be loaded.'},{status:503,headers});}
}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({message:'Invalid request origin.'},{status:403,headers});
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});
 try{const bytes=await boundedBytes(request,2.2*1024*1024);const form=await new Response(new Uint8Array(bytes),{headers:{'content-type':request.headers.get('content-type')||''}}).formData();const file=form.get('file'),id=String(form.get('requestId')||'');if(!(file instanceof File))throw Error('Choose an Excel .xlsx or CSV file.');const data=new Uint8Array(await file.arrayBuffer()),rows=await readInventorySheet(file.name,data);return Response.json({batch:await createImport(id,file.name,rows,actor.member.id,data)},{headers});}catch(error){return Response.json({message:error instanceof Error?error.message:'The upload could not be read.'},{status:400,headers});}
}
