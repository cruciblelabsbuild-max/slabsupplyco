/** Only verified Google identities can redeem server-managed complimentary access. */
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
