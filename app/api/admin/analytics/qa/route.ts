import {tradeActor} from '../../../../../lib/trades/access';
import {publicFormBody} from '../../../../../lib/public-form-request';
import {createMeasurementQa} from '../../../../../lib/measurement-qa';
export async function POST(request:Request){
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403});
 try{const body=await publicFormBody(request,1000),run=await createMeasurementQa(actor.member.id,String(body.testCode||''));return Response.json({runId:run.id,url:`/api/analytics/qa?token=${run.token}`},{headers:{'Cache-Control':'private, no-store'}});}catch{return Response.json({message:'Verification could not start. Check the Meta Test events code.'},{status:400});}
}
