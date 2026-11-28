import {getMember} from '../../../../../lib/member-session';
import {tradeActor} from '../../../../../lib/trades/access';
import {validId} from '../../../../../lib/trades/model';
import {ticketDocument} from '../../../../../lib/tickets/store';
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){const member=await getMember();if(!member)return new Response(null,{status:401});const {id}=await params;if(!validId(id))return new Response(null,{status:404});try{const admin=(await tradeActor())?.admin,doc=await ticketDocument(id,admin?undefined:member.id);if(!doc)return new Response(null,{status:404});return new Response(Buffer.from(doc.content,'base64'),{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="collect-a-con-ticket.pdf"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"}});}catch{return new Response(null,{status:503});}}
