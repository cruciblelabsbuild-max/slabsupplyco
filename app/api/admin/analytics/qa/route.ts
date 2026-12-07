import {measurementQaTarget} from '../../../../../lib/measurement-qa-target';
import {tradeActor} from '../../../../../lib/trades/access';
import {publicFormBody} from '../../../../../lib/public-form-request';
import {createMeasurementQa} from '../../../../../lib/measurement-qa';
export async function POST(request:Request){
 const actor=await tradeActor();if(!actor?.admin)return Response.json({message:'Admin access required.'},{status:403});
 try{const body=await publicFormBody(request,1000);const destination=measurementQaTarget(new URL(request.url).origin,new URLSearchParams({destination:String(body.destination||'/')})).pathname;const run=await createMeasurementQa(actor.member.id,String(body.testCode||''));return Response.json({runId:run.id,url:`/api/analytics/qa?token=${run.token}&destination=${encodeURIComponent(destination)}`},{headers:{'Cache-Control':'private, no-store'}});}catch{return Response.json({message:'Verification could not start. Check the Meta Test events code.'},{status:400});}
}
