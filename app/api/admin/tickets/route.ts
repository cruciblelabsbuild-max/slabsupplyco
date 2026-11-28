import {after} from 'next/server';
import {tradeActor} from '../../../../lib/trades/access';
import {validId} from '../../../../lib/trades/model';
import {listTickets,deliverTicket} from '../../../../lib/tickets/store';
import {maxTicketBytes,TicketError} from '../../../../lib/tickets/events';
import {dispatchEmails} from '../../../../lib/email/dispatch';
const headers={'Cache-Control':'private, no-store'};
export async function GET(){if(!(await tradeActor())?.admin)return new Response(null,{status:403});try{return Response.json({tickets:await listTickets()},{headers});}catch{return Response.json({message:'Ticket requests could not load.'},{status:503,headers});}}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return new Response(null,{status:403});const actor=await tradeActor();if(!actor?.admin)return new Response(null,{status:403});
 if(Number(request.headers.get('content-length')||0)>maxTicketBytes+20000)return new Response(null,{status:413});
 try{const data=await request.formData(),id=data.get('id'),file=data.get('ticket');if(!validId(id)||!(file instanceof File)||file.size>maxTicketBytes||data.get('holderConfirmed')!=='true')throw new TicketError('Choose a PDF and confirm it is issued to the named membership holder.');await deliverTicket(id,actor.member.id,file.name,new Uint8Array(await file.arrayBuffer()));after(dispatchEmails);return Response.json({tickets:await listTickets()},{headers});}catch(error){return Response.json({message:error instanceof TicketError?error.message:'The ticket could not be delivered.'},{status:409,headers});}
}
