import {after} from 'next/server';
import {dispatchEmails} from '../../../../lib/email/dispatch';
import {clerkClient} from '@clerk/nextjs/server';
import {getMember} from '../../../../lib/member-session';
import {membershipForUser} from '../../../../lib/member-subscription';
import {ticketPeriod,availableTicketEvents,TicketError} from '../../../../lib/tickets/events';
import {listTickets,requestTicket} from '../../../../lib/tickets/store';
const headers={'Cache-Control':'private, no-store'};
export async function GET(){const member=await getMember();if(!member)return Response.json({message:'Sign in to view your ticket.'},{status:401,headers});try{const membership=await membershipForUser(member.id);return Response.json({tickets:await listTickets(member.id),events:availableTicketEvents(),periodStart:membership.periodStart??null,periodEnd:membership.periodEnd??null,active:(()=>{try{ticketPeriod(membership);return true;}catch{return false;}})()},{headers});}catch{return Response.json({message:'Ticket requests could not load. Please refresh.'},{status:503,headers});}}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return new Response(null,{status:403});const member=await getMember();if(!member)return new Response(null,{status:401});
 try{const raw=await request.text();if(raw.length>1000)return new Response(null,{status:413});const body=JSON.parse(raw);if(typeof body?.eventId!=='string')throw new TicketError('Choose an event.');const period=ticketPeriod(await membershipForUser(member.id)),user=await(await clerkClient()).users.getUser(member.id);const ticket=await requestTicket({userId:member.id,name:user.fullName||member.name,email:member.email||'',period,eventId:body.eventId});after(dispatchEmails);return Response.json({ticket},{headers});}catch(error){return Response.json({message:error instanceof TicketError?error.message:'Your ticket could not be requested.'},{status:409,headers});}
}
