type ReferralStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export const enrollmentReferralKey=(mode:'test'|'live')=>`ssc_enrollment_referral_${mode}_v1`;
export function saveEnrollmentReferral(storage:ReferralStorage,mode:'test'|'live',value:string){
 const code=value.trim().toUpperCase();storage.removeItem('ssc_referral_code');
 if(code)storage.setItem(enrollmentReferralKey(mode),code);else storage.removeItem(enrollmentReferralKey(mode));
 return code;
}
export function restoreEnrollmentReferral(storage:ReferralStorage,mode:'test'|'live',urlCode:string|null){
 // Legacy, unscoped values can originate in the old test environment. Never migrate them.
 storage.removeItem('ssc_referral_code');
 return saveEnrollmentReferral(storage,mode,urlCode??storage.getItem(enrollmentReferralKey(mode))??'');
}
