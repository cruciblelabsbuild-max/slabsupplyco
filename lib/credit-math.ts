export function creditPayment(total:number,available:number,use=true){
 if(![total,available].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Invalid order amount.');
 let credit=use?Math.min(total,available):0;let cash=total-credit;
 if(cash>0&&cash<50){credit=Math.max(0,total-50);cash=total-credit;}
 return {creditCents:credit,cashCents:cash};
}
