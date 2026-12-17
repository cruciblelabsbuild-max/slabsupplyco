import {isMembershipMetadata} from './membership-plan';
import {createHash} from 'node:crypto';
export function checkoutMeasurement(session:{id:string;livemode:boolean;status:string|null;currency:string|null;amount_total:number|null;client_reference_id:string|null;metadata:Record<string,string>|null},userId:string,live:boolean){
 const m=session.metadata;if(session.livemode!==live||session.status!=='open'||session.currency!=='usd'||session.client_reference_id!==userId||m?.clerk_user_id!==userId||m.phase!==(live?'live':'test')||!['membership-v2','bag-order-v2','card-order-v1'].includes(m.kind||''))return null;
 return {id:createHash('sha256').update('ssc-initiate-checkout:'+session.id).digest('hex'),kind:m.kind,membership:isMembershipMetadata(m),value:typeof session.amount_total==='number'?session.amount_total/100:undefined};
}
