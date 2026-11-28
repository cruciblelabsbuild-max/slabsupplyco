/** One explicit environment boundary for billing, identity and persisted business data. */
export type StripeMode='test'|'live';
export function stripeMode(env:Record<string,string|undefined>=process.env):StripeMode{
 const mode=env.STRIPE_MODE||'test';if(mode!=='test'&&mode!=='live')throw Error('Invalid billing mode.');
 if(mode==='live'&&env.VERCEL_ENV&&env.VERCEL_ENV!=='production')throw Error('Live billing is restricted to production.');return mode;
}
export const matchesStripeMode=(record:{livemode?:boolean})=>Boolean(record.livemode)===(stripeMode()==='live');
export const matchesStripePhase=(phase:unknown)=>phase===stripeMode();
export const stripeCustomerField=()=>stripeMode()==='live'?'stripeLiveCustomerId':'stripeTestCustomerId';
export function stripeSecret(env:Record<string,string|undefined>=process.env){
 const mode=stripeMode(env),key=(mode==='live'?env.STRIPE_LIVE_SECRET_KEY:env.STRIPE_SECRET_KEY)||'';
 if(!(mode==='live'?/^(?:sk|rk)_live_/:/^(?:sk|rk)_test_/).test(key))throw Error('Billing credentials do not match the configured mode.');return key;
}
export const stripePriceId=(env:Record<string,string|undefined>=process.env)=>stripeMode(env)==='live'?env.STRIPE_LIVE_ANNUAL_PRICE_ID||'':env.STRIPE_ANNUAL_PRICE_ID||'';
export const stripeWebhookSecret=(env:Record<string,string|undefined>=process.env)=>stripeMode(env)==='live'?env.STRIPE_LIVE_WEBHOOK_SECRET:env.STRIPE_WEBHOOK_SECRET;
export const validStripeSessionId=(id:unknown):id is string=>typeof id==='string'&&(stripeMode()==='live'?/^cs_live_[A-Za-z0-9_]{10,240}$/:/^cs_test_[A-Za-z0-9_]{10,240}$/).test(id);
