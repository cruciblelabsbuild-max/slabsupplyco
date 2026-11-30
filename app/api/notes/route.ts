import {after} from 'next/server';
import {dispatchEmails} from '../../../lib/email/dispatch';
import {FormRequestError,publicFormBody} from '../../../lib/public-form-request';
import {asText,isEmail,json,validFormTiming} from '../../../lib/form-utils';
import {noteIpHash,saveSiteNote,validNoteId} from '../../../lib/site-notes';
export const runtime='nodejs';
export const maxDuration=300;
export async function POST(request:Request){
 try{
  const body=await publicFormBody(request,12000);
  if(asText(body.company,80))return json({message:'Thanks—we’ve received your note.'});
  const firstName=asText(body.firstName,60),email=asText(body.email,160).toLowerCase(),message=asText(body.message,1600);
  if(!firstName||!isEmail(email)||message.length<8||body.consent!==true)return json({message:'Please complete the required fields and confirm email consent.'},400);
  if(!validNoteId(body.requestId))return json({message:'Please reopen the note form and try again.'},400);
  if(!validFormTiming(body.startedAt))return json({message:'Please wait a moment and submit again.'},429);
  await saveSiteNote({id:body.requestId,firstName,email,message,ipHash:noteIpHash(request)});
  after(dispatchEmails);
  return json({message:'Thanks—we’ve received your note. Our team will reply by email.'},201);
 }catch(error){
  if(error instanceof FormRequestError)return json({message:'Please submit this form from Slab Supply Co.'},error.status);
  const detail=error instanceof Error?error.message:'';
  if(detail.includes('NOTE_RATE_LIMIT'))return json({message:'Too many recent notes. Please try again tomorrow, or email hello@slabsupply.co.'},429);
  if(detail.includes('NOTE_REQUEST_CHANGED'))return json({message:'Your previous note was received. Reopen the form to send another note.'},409);
  console.error('Contact note submission could not be saved.');
  return json({message:'We couldn’t send your note just now. Please try again or email hello@slabsupply.co.'},503);
 }
}
