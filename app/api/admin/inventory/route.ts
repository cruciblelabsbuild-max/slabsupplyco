import {listingRemovalInput,removeListing} from '../../../../lib/inventory-listing-removal';
import {ensureInventoryAdjustments,stockAdjustmentInput,adjustInventory} from '../../../../lib/inventory-adjustments';
import {readPricingRecords} from '../../../../lib/card-pricing-store';
import {tradeActor} from '../../../../lib/trades/access';
import {catalogSnapshot} from '../../../../lib/inventory-catalog';
import {createImport,recentImports} from '../../../../lib/inventory-import-store';
import {readInventorySheet} from '../../../../lib/inventory-import-input';
import {boundedBytes} from '../../../../lib/bounded-request';
import {inventoryDb} from '../../../../lib/inventory-db';
export const runtime='nodejs';
export const maxDuration=60;
const headers={'Cache-Control':'no-store'};
export async function GET(request:Request){
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});
 try{await ensureInventoryAdjustments();const showRemoved=new URL(request.url).searchParams.get('removed')==='1',catalog=await catalogSnapshot(showRemoved);const stock=await inventoryDb()`SELECT u.product_slug,count(*) FILTER(WHERE i.status='available')::int AS available,count(*) FILTER(WHERE i.status='reserved')::int AS reserved,count(*) FILTER(WHERE i.status='sold')::int AS sold,count(*) FILTER(WHERE i.status='withdrawn')::int AS withdrawn FROM ssc_catalog_units u JOIN ssc_inventory i ON i.slug=u.slug GROUP BY u.product_slug`;return Response.json({products:catalog.products,removedSlugs:catalog.removedSlugs,stock,costs:Object.fromEntries((await readPricingRecords(showRemoved)).map(row=>[row.slug,row.fullCostCents??null])),imports:await recentImports()},{headers});}catch{return Response.json({message:'Inventory could not be loaded.'},{status:503,headers});}
}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({message:'Invalid request origin.'},{status:403,headers});
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});
 try{const bytes=await boundedBytes(request,2.2*1024*1024);const form=await new Response(new Uint8Array(bytes),{headers:{'content-type':request.headers.get('content-type')||''}}).formData();const file=form.get('file'),id=String(form.get('requestId')||'');if(!(file instanceof File))throw Error('Choose an Excel .xlsx or CSV file.');const data=new Uint8Array(await file.arrayBuffer()),rows=await readInventorySheet(file.name,data);return Response.json({batch:await createImport(id,file.name,rows,actor.member.id,data)},{headers});}catch(error){return Response.json({message:error instanceof Error?error.message:'The upload could not be read.'},{status:400,headers});}
}

export async function PATCH(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({message:'Invalid request origin.'},{status:403,headers});
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});
 try{const body=JSON.parse((await boundedBytes(request,2000)).toString());if(body?.action==='archive'||body?.action==='unarchive'){const parsed=listingRemovalInput.safeParse(body);if(!parsed.success)return Response.json({message:'Choose a valid listing action.'},{status:400,headers});await removeListing(parsed.data,actor.member.id);return Response.json({message:body.action==='archive'?'Listing removed from the storefront and admin lists. Order and financial history are preserved.':'Listing restored.'},{headers});}const parsed=stockAdjustmentInput.safeParse(body);if(!parsed.success)return Response.json({message:'Choose a card, quantity and stock action.'},{status:400,headers});const result=await adjustInventory(parsed.data,actor.member.id);return Response.json({message:`${result.quantity} ${result.quantity===1?'copy':'copies'} ${result.action==='withdraw'?'removed from sale':'restored to sale'}. No sale was recorded.`},{headers});}
 catch(error){const message=String(error);return Response.json({message:message.includes('LISTING_REMOVED')?'Restore this listing before adjusting its stock.':message.includes('LISTING_IN_CHECKOUT')?'This listing has an active checkout. Wait for it to complete or expire before removing it.':message.includes('NOT_ENOUGH_ADJUSTABLE_STOCK')?'There are not enough eligible copies. Sold copies and cards in active checkout cannot be changed.':message.includes('ADJUSTMENT_REQUEST_REUSED')?'This request has already been used. Refresh inventory before trying again.':'Inventory could not be adjusted. Refresh and try again.'},{status:409,headers});}
}
