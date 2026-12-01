/** Account navigation never supplies an enrollment or payment-resume intent. */
export function accountEntryDestination(state:string):'/account'|'/join'|null{
 if(state==='active-test')return '/account';
 if(state==='none')return '/join';
 // A failed or unknown lookup is not proof that another membership is needed.
 return null;
}
