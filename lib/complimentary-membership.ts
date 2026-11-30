export type ComplimentaryIdentity={id:string;primaryEmailAddressId:string|null;emailAddresses:{id:string;emailAddress:string;verification:{status:string}|null}[];externalAccounts:{provider:string;emailAddress:string}[]};
export function verifiedPrimaryEmail(user:Pick<ComplimentaryIdentity,'primaryEmailAddressId'|'emailAddresses'>){
 return user.emailAddresses.find(e=>e.id===user.primaryEmailAddressId&&e.verification?.status==='verified')?.emailAddress.toLowerCase()||null;
}
export function canRedeemComplimentaryGrant(user:ComplimentaryIdentity,grant:{clerk_user_id:string|null},email:string){
 if(verifiedPrimaryEmail(user)!==email.toLowerCase())return false;
 return grant.clerk_user_id!==null?grant.clerk_user_id===user.id:verifiedGoogleEmail(user)===email.toLowerCase();
}
/** Legacy email grants require Google; new grants can be bound to one authenticated account. */
export function verifiedGoogleEmail(user:{primaryEmailAddressId:string|null;emailAddresses:{id:string;emailAddress:string;verification:{status:string}|null}[];externalAccounts:{provider:string;emailAddress:string}[]}){
 const primary=user.emailAddresses.find(e=>e.id===user.primaryEmailAddressId&&e.verification?.status==='verified');
 if(!primary||!user.externalAccounts.some(a=>a.provider==='oauth_google'&&a.emailAddress.toLowerCase()===primary.emailAddress.toLowerCase()))return null;
 return primary.emailAddress.toLowerCase();
}
export function complimentaryPeriod(userId:string,grantedAt:string,now=new Date()){
 const anchor=new Date(grantedAt);if(!Number.isFinite(anchor.getTime())||anchor>now)throw Error('Invalid membership grant.');
 const start=new Date(anchor);start.setUTCFullYear(now.getUTCFullYear());if(start>now)start.setUTCFullYear(start.getUTCFullYear()-1);
 const end=new Date(anchor);end.setUTCFullYear(start.getUTCFullYear()+1);
 return {state:'active-test' as const,complimentary:true,renewsAt:null,activeUntil:null,subscriptionId:`complimentary:${userId}`,periodStart:Math.floor(start.getTime()/1000),periodEnd:Math.floor(end.getTime()/1000)};
}
