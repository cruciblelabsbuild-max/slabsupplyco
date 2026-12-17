import {membershipMetadataPlan,type MembershipPlan} from './membership-plan';
import {stripeMode} from './stripe-mode';
export type MembershipSubscriptionRecord={livemode:boolean;metadata:Record<string,string>|null;items?:{data:{quantity?:number;current_period_start?:number;current_period_end?:number;price:{id:string;livemode?:boolean;currency?:string;unit_amount?:number|null;type?:string;product?:string|{id:string};recurring?:{interval:string;interval_count?:number;usage_type?:string}|null}}[]}};
const validTime=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0&&value*1000<=8640000000000000;
/** Existing subscriptions may retain archived Prices. The allowlisted actual item, not metadata alone, proves its plan. */
export function verifiedMembershipItem(subscription:MembershipSubscriptionRecord,env:Record<string,string|undefined>=process.env){
 const mode=stripeMode(env),live=mode==='live',metadata=subscription.metadata,plan=membershipMetadataPlan(metadata);
 if(!plan||subscription.livemode!==live||metadata?.phase&&metadata.phase!==mode||metadata?.membership!=='founding-annual'&&metadata?.membership_plan!==plan)return null;
 const prefix=live?'STRIPE_LIVE_':'STRIPE_';
 const prices:[string|undefined,MembershipPlan,number,'year'|'month',boolean][]=[[env[prefix+'ANNUAL_PRICE_ID'],'annual',14900,'year',true],[env[prefix+'STANDARD_ANNUAL_PRICE_ID'],'annual',14999,'year',false],[env[prefix+'MONTHLY_PRICE_ID'],'monthly',1999,'month',false]];
 const items=subscription.items?.data||[];
 if(items.length!==1)return null;
 const item=items[0],price=item.price,configured=prices.find(([id,p])=>id&&id===price.id&&p===plan);
 if(!configured)return null;
 const [, ,amount,interval,legacy]=configured,productId=typeof price.product==='string'?price.product:price.product?.id,configuredProduct=env[prefix+(plan==='monthly'?'MONTHLY_PRODUCT_ID':'ANNUAL_PRODUCT_ID')];
 if(price.livemode!==live||price.currency!=='usd'||price.unit_amount!==amount||price.type!=='recurring'||price.recurring?.interval!==interval||price.recurring.interval_count!==1||price.recurring.usage_type!=='licensed'||item.quantity!==undefined&&item.quantity!==1||!productId||(!legacy&&!configuredProduct)||configuredProduct&&configuredProduct!==productId||!validTime(item.current_period_start)||!validTime(item.current_period_end)||item.current_period_end<=item.current_period_start)return null;
 if(metadata?.membership_price&&metadata.membership_price!==price.id||metadata?.membership_interval&&metadata.membership_interval!==interval||metadata?.membership_recurring_cents&&metadata.membership_recurring_cents!==String(amount))return null;
 return {plan,priceId:price.id,productId,recurringCents:amount,amountCents:amount,interval,periodStart:item.current_period_start,periodEnd:item.current_period_end,legacy};
}
/** Calendar benefit years keep their original day/time, including a clamped leap-day anniversary. */
export function membershipBenefitYear(anchor:number,now=Date.now()){
 if(!validTime(anchor)||!Number.isFinite(now)||now<anchor*1000)throw Error('Membership benefit period unavailable.');
 const original=new Date(anchor*1000),current=new Date(now);
 const anniversary=(year:number)=>{const d=new Date(original);d.setUTCDate(1);d.setUTCFullYear(year);const last=new Date(Date.UTC(year,original.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(original.getUTCDate(),last));return d;};
 let year=current.getUTCFullYear(),start=anniversary(year);if(start.getTime()>now)start=anniversary(--year);
 return {start:Math.floor(start.getTime()/1000),end:Math.floor(anniversary(year+1).getTime()/1000)};
}
