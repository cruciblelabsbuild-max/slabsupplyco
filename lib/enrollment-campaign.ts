import {restoreEnrollmentReferral,saveEnrollmentReferral} from './enrollment-referral';
type IntentStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export const scannerOfferCode=(value:unknown)=>typeof value==='string'&&value.trim().toUpperCase()==='SLAB10'?'SLAB10':undefined;
export const enrollmentCampaignKey=(mode:'test'|'live')=>`ssc_enrollment_campaign_${mode}_v1`;
export function saveEnrollmentCampaign(storage:IntentStorage,mode:'test'|'live',code:unknown,now=Date.now()){
 const offer=scannerOfferCode(code);if(offer)storage.setItem(enrollmentCampaignKey(mode),JSON.stringify({code:offer,at:now}));else storage.removeItem(enrollmentCampaignKey(mode));return offer;
}
export function restoreEnrollmentCampaign(storage:IntentStorage,mode:'test'|'live',now=Date.now()){
 try{const saved=JSON.parse(storage.getItem(enrollmentCampaignKey(mode))||'null');if(scannerOfferCode(saved?.code)&&typeof saved.at==='number'&&now>=saved.at&&now-saved.at<1800000)return 'SLAB10';}catch{}
 storage.removeItem(enrollmentCampaignKey(mode));return undefined;
}
export function saveEnrollmentCode(storage:IntentStorage,mode:'test'|'live',value:string,now=Date.now()){
 const code=value.trim().toUpperCase();
 if(scannerOfferCode(code)){saveEnrollmentReferral(storage,mode,'');saveEnrollmentCampaign(storage,mode,code,now);}
 else{saveEnrollmentCampaign(storage,mode,null);saveEnrollmentReferral(storage,mode,code);}
 return code;
}
/** An explicit first-party offer replaces stored affiliate intent; neither becomes the other. */
export function restoreEnrollmentCode(storage:IntentStorage,mode:'test'|'live',offer:string|null,referral:string|null,now=Date.now()){
 if(offer?.trim()&&referral?.trim()){saveEnrollmentCode(storage,mode,'',now);return {code:'',conflict:true};}
 if(offer!==null)return {code:saveEnrollmentCode(storage,mode,scannerOfferCode(offer)||'',now),conflict:false};
 if(referral!==null)return {code:saveEnrollmentCode(storage,mode,referral,now),conflict:false};
 const campaign=restoreEnrollmentCampaign(storage,mode,now);
 return {code:saveEnrollmentCode(storage,mode,campaign||restoreEnrollmentReferral(storage,mode,null),now),conflict:false};
}
export const enrollmentOfferQuery=(offer:unknown)=>scannerOfferCode(offer)?'&offer=SLAB10':'';
