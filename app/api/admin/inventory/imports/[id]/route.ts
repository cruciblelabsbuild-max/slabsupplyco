import {tradeActor} from '../../../../../../lib/trades/access';
import {getImport,resolveImportRow,publishImportRow} from '../../../../../../lib/inventory-import-store';
import {boundedBytes} from '../../../../../../lib/bounded-request';
export const runtime='nodejs';export const maxDuration=120;
const headers={'Cache-Control':'no-store'};
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});try{return Response.json({batch:await getImport((await params).id)},{headers});}catch{return Response.json({message:'Import not found.'},{status:404,headers});}}
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({message:'Invalid request origin.'},{status:403,headers});const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403,headers});
 try{const body=JSON.parse((await boundedBytes(request,12000)).toString()),id=(await params).id;if(!body||typeof body.rowId!=='string')throw Error('Choose an import row.');const batch=body.action==='resolve'?await resolveImportRow(id,body.rowId,body.edits,typeof body.choice==='string'?body.choice:undefined):body.action==='publish'?await publishImportRow(id,body.rowId,actor.member.id):null;if(!batch)throw Error('Choose a supported import action.');return Response.json({batch},{headers});}catch(error){return Response.json({message:error instanceof Error?error.message:'This row could not be saved.'},{status:400,headers});}
}
