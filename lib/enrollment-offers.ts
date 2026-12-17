import {parseMembershipPlan,type MembershipPlan} from './membership-plan';
import {membershipQuote,type MembershipQuote} from './checkout-presentation';
import type {CardOfferQuote} from './card-offer-core';
import {restoreEnrollmentCampaign,saveEnrollmentCampaign,scannerOfferCode} from './enrollment-campaign';
import {enrollmentReferralKey,saveEnrollmentReferral} from './enrollment-referral';

export type OfferMode='test'|'live';
export type EnrollmentOfferStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export type CodeQuote=MembershipQuote&{code:string;kind?:'membership-campaign';offerCode?:string;termsVersion?:string;expiresAt?:number;requiresSignIn?:boolean};
export const enrollmentCardOfferKey=(mode:OfferMode)=>`ssc_enrollment_card_offer_${mode}_v1`;
const normalized=(value:unknown)=>typeof value==='string'?value.trim().toUpperCase():'';
const storedCode=(value:unknown)=>/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(normalized(value))?normalized(value):'';
export function saveEnrollmentCardOffer(storage:EnrollmentOfferStorage,mode:OfferMode,value:string){const code=scannerOfferCode(value)?'':storedCode(value);if(code)storage.setItem(enrollmentCardOfferKey(mode),code);else storage.removeItem(enrollmentCardOfferKey(mode));return code;}
export function restoreEnrollmentCardOffer(storage:EnrollmentOfferStorage,mode:OfferMode){const value=storage.getItem(enrollmentCardOfferKey(mode)),code=scannerOfferCode(value)?'':storedCode(value);if(!code)storage.removeItem(enrollmentCardOfferKey(mode));return code;}
export function clearEnrollmentCardOffer(storage:EnrollmentOfferStorage,mode:OfferMode){storage.removeItem(enrollmentCardOfferKey(mode));}
export function saveEnrollmentMembershipOffer(storage:EnrollmentOfferStorage,mode:OfferMode,value:string,now=Date.now()){
 const code=storedCode(value);
 if(scannerOfferCode(code)){saveEnrollmentReferral(storage,mode,'');saveEnrollmentCampaign(storage,mode,code,now);}
 else{saveEnrollmentCampaign(storage,mode,null,now);saveEnrollmentReferral(storage,mode,code);}
 return code;
}
export type EnrollmentOfferCandidate={code:string;origin:'url'|'legacy';policy:'replace'|'conflict'|'ignore';previouslyStored:boolean};
export function restoreEnrollmentOffers(storage:EnrollmentOfferStorage,mode:OfferMode,urlOffer:string|null,urlRef:string|null,initialOfferCode?:string,now=Date.now()){
 storage.removeItem('ssc_referral_code');
 const cardCode=restoreEnrollmentCardOffer(storage,mode),campaign=restoreEnrollmentCampaign(storage,mode,now)||'',legacy=storedCode(storage.getItem(enrollmentReferralKey(mode)));
 const requestedOffer=urlOffer!==null?normalized(urlOffer):scannerOfferCode(initialOfferCode)||'',explicitOffer=!!requestedOffer;
 const membershipCode=explicitOffer?requestedOffer:campaign,candidates:EnrollmentOfferCandidate[]=[];
 if(legacy&&legacy!==membershipCode)candidates.push({code:legacy,origin:'legacy',policy:explicitOffer||campaign?'ignore':'replace',previouslyStored:true});
 const ref=normalized(urlRef);
 if(ref&&ref!==membershipCode){const previous=candidates.findIndex(candidate=>candidate.code===ref);if(previous>=0)candidates.splice(previous,1);candidates.push({code:ref,origin:'url',policy:explicitOffer?'conflict':'replace',previouslyStored:ref===legacy||ref===cardCode});}
 return {membershipCode,cardCode,candidates,invalidOffer:explicitOffer&&!scannerOfferCode(requestedOffer),changedMembership:explicitOffer&&requestedOffer!==(campaign||legacy)&&!!(campaign||legacy)};
}

export type EnrollmentOffersState={restored:boolean;input:string;status:string;blocked:boolean;membership:CodeQuote|null;cardOffer:CardOfferQuote|null;fallbackQuote:MembershipQuote|null;hasMembershipIntent:boolean;hasCardIntent:boolean;contextKey:string};
export type EnrollmentOffersContext={signedIn:boolean;slugs:string[];subtotalCents:number;plan?:MembershipPlan};
export const enrollmentOffersContextKey=(context:EnrollmentOffersContext)=>JSON.stringify([context.signedIn,context.slugs,context.subtotalCents,context.plan||'annual']);
type QuoteResult=CodeQuote|CardOfferQuote;
type Slot<T>={intent:string;value:T|null;state:'empty'|'checking'|'valid'|'failed'|'rejected';error:string};
const emptySlot=<T>():Slot<T>=>({intent:'',value:null,state:'empty',error:''});
const quoteKeys=['regularCents','foundingDiscountCents','codeDiscountCents','membershipCents'] as const;
export function validEnrollmentMembershipQuote(value:unknown):value is MembershipQuote&Record<string,unknown>{
 if(!value||typeof value!=='object')return false;const q=value as MembershipQuote;
 return quoteKeys.every(key=>Number.isSafeInteger(q[key])&&q[key]>=0)&&q.regularCents>0&&q.membershipCents>=50&&q.regularCents-q.foundingDiscountCents-q.codeDiscountCents===q.membershipCents;
}
function parseCodeQuote(value:unknown,code:string,context:EnrollmentOffersContext,now:number):QuoteResult{
 if(!value||typeof value!=='object')throw Error('We couldn’t check your code. Try again.');
 const q=value as Record<string,unknown>;
 if(normalized(q.code)!==code)throw Error('We couldn’t verify this code. Try again.');
 if(q.kind==='cards'){
  const keys=['discountCents','subtotalCents','totalCents','percentBps','capCents','revision'];
  if(!keys.every(key=>Number.isSafeInteger(q[key]))||Number(q.discountCents)<0||Number(q.subtotalCents)<1||Number(q.discountCents)>=Number(q.subtotalCents)||Number(q.totalCents)!==Number(q.subtotalCents)-Number(q.discountCents)||Number(q.percentBps)<1||Number(q.percentBps)>9900||Number(q.capCents)<1||Number(q.revision)<1||typeof q.firstOrderOnly!=='boolean')throw Error('We couldn’t verify this card discount. Try again.');
  if(q.subtotalCents!==context.subtotalCents)throw Error('Your card prices changed. Refresh your bag and retry the code.');
  return {...q,code} as CardOfferQuote;
 }
 if(!validEnrollmentMembershipQuote(q))throw Error('We couldn’t verify this membership offer. Try again.');
 const selectedPlan=context.plan||'annual',quotedPlan=q.plan===undefined?'annual':parseMembershipPlan(q.plan);
 if(selectedPlan==='monthly')throw Error('This code applies to Annual membership.');
 if(!quotedPlan||quotedPlan!==selectedPlan)throw Error('Your membership plan changed. Retry the code.');
 if(q.kind!==undefined&&q.kind!=='membership-campaign')throw Error('This code is not available.');
 if(q.kind==='membership-campaign'){
  if(code!=='SLAB10'||q.offerCode!=='SLAB10'||typeof q.termsVersion!=='string'||!q.termsVersion||q.termsVersion.length>200||!Number.isFinite(q.expiresAt)||Number(q.expiresAt)<=now)throw Error('This membership offer has expired. Remove it to continue on the current terms.');
  if(context.signedIn&&q.requiresSignIn===true)throw Error('Your sign-in is still being verified. Retry the membership code.');
 }
 return {...membershipQuote(0,now,selectedPlan),...q,plan:selectedPlan,code} as CodeQuote;
}
const sameQuote=(a:QuoteResult|null,b:QuoteResult)=>{
 if(!a)return true;
 if(a.kind==='cards'&&b.kind==='cards')return a.code===b.code&&a.discountCents===b.discountCents&&a.subtotalCents===b.subtotalCents&&a.totalCents===b.totalCents&&a.revision===b.revision&&a.capCents===b.capCents&&a.percentBps===b.percentBps&&a.firstOrderOnly===b.firstOrderOnly;
 if(a.kind==='cards'||b.kind==='cards')return false;
 return a.code===b.code&&a.plan===b.plan&&a.interval===b.interval&&a.currency===b.currency&&a.recurringCents===b.recurringCents&&quoteKeys.every(key=>a[key]===b[key])&&a.termsVersion===b.termsVersion&&a.expiresAt===b.expiresAt&&a.offerCode===b.offerCode;
};
export type EnrollmentOfferReply={ok:boolean;body:unknown};
type ControllerOptions={mode:OfferMode;request:(code:string,context:EnrollmentOffersContext,signal:AbortSignal)=>Promise<EnrollmentOfferReply>;onInvalidate:()=>void;now?:()=>number;debounceMs?:number;syncUrl?:(membershipCode:string)=>void};
/** Keeps independent, server-validated membership and card slots. Stored values are intents, never prices. */
export class EnrollmentOffersController{
 private readonly listeners=new Set<()=>void>();
 private membershipSlot=emptySlot<CodeQuote>();private cardSlot=emptySlot<CardOfferQuote>();
 private candidates:EnrollmentOfferCandidate[]=[];private candidatePending=new Set<EnrollmentOfferCandidate>();private input='';private inputError='';private note='';private conflict='';private fallbackQuote:MembershipQuote|null=null;
 private context:EnrollmentOffersContext={signedIn:false,slugs:[],subtotalCents:0};private storage:EnrollmentOfferStorage|null=null;private started=false;private disposed=false;private restored=false;private invalidCampaignIntent=false;private generation=0;private membershipChoice=0;private cardChoice=0;
 private requests=new Map<string,AbortController>();private entryTimer:ReturnType<typeof setTimeout>|null=null;private expiryTimer:ReturnType<typeof setTimeout>|null=null;
 private readonly now:()=>number;private readonly debounceMs:number;
 private snapshot:EnrollmentOffersState={restored:false,input:'',status:'',blocked:true,membership:null,cardOffer:null,fallbackQuote:null,hasMembershipIntent:false,hasCardIntent:false,contextKey:''};
 constructor(private readonly options:ControllerOptions){this.now=options.now||Date.now;this.debounceMs=options.debounceMs??350;}
 subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>{this.listeners.delete(listener);};};
 getSnapshot=()=>this.snapshot;
 private hasCards(){return this.context.slugs.length>0&&this.context.subtotalCents>0;}
 private emit(){
  const activeSlots=this.hasCards()?[this.membershipSlot,this.cardSlot]:[this.membershipSlot];
  const member=this.membershipSlot.value&&this.membershipSlot.value.plan===(this.context.plan||'annual')&&!(this.context.signedIn&&this.membershipSlot.value.requiresSignIn)?this.membershipSlot.value:null;
  const card=this.hasCards()&&this.cardSlot.value?.subtotalCents===this.context.subtotalCents?this.cardSlot.value:null;
  const checking=this.candidatePending.size>0||activeSlots.some(slot=>slot.state==='checking');
  const errors=this.membershipSlot.error||(this.hasCards()?this.cardSlot.error:'');
  this.snapshot={restored:this.restored,input:this.input,status:this.inputError||this.conflict||errors||(this.input.trim()?'Checking code…':checking?'Checking your codes…':this.note),blocked:!this.restored||!!this.input.trim()||!!this.conflict||this.candidatePending.size>0||activeSlots.some(slot=>!!slot.intent&&slot.state!=='valid')||!!this.membershipSlot.intent&&!member||this.hasCards()&&!!this.cardSlot.intent&&!card,membership:member,cardOffer:card,fallbackQuote:this.fallbackQuote,hasMembershipIntent:!!this.membershipSlot.intent||!!this.conflict,hasCardIntent:!!this.cardSlot.intent,contextKey:enrollmentOffersContextKey(this.context)};
  for(const listener of this.listeners)listener();
 }
 private persistMembership(){if(this.storage)try{saveEnrollmentMembershipOffer(this.storage,this.options.mode,this.membershipSlot.intent,this.now());}catch{}}
 private persistCard(){if(this.storage)try{saveEnrollmentCardOffer(this.storage,this.options.mode,this.cardSlot.intent);}catch{}}
 private syncUrl(){if(this.invalidCampaignIntent&&this.membershipSlot.intent)return;this.options.syncUrl?.(this.membershipSlot.intent);}
 private cancel(key:string){this.requests.get(key)?.abort();this.requests.delete(key);}
 private cancelRequests(){for(const request of this.requests.values())request.abort();this.requests.clear();if(this.entryTimer)clearTimeout(this.entryTimer);this.entryTimer=null;}
 start(storage:EnrollmentOfferStorage,urlOffer:string|null,urlRef:string|null,initialOfferCode:string|undefined,context:EnrollmentOffersContext){
  this.context={...context,slugs:[...context.slugs]};
  if(this.started){if(this.disposed){this.disposed=false;this.revalidate();}return;}
  this.started=true;this.storage=storage;
  let restored:ReturnType<typeof restoreEnrollmentOffers>;
  try{restored=restoreEnrollmentOffers(storage,this.options.mode,urlOffer,urlRef,initialOfferCode,this.now());}catch{restored={membershipCode:scannerOfferCode(urlOffer||initialOfferCode)||'',cardCode:'',candidates:urlRef?[{code:normalized(urlRef),origin:'url',policy:scannerOfferCode(urlOffer||initialOfferCode)?'conflict':'replace',previouslyStored:false}]:[],invalidOffer:!!urlOffer&&!scannerOfferCode(urlOffer),changedMembership:false};}
  this.membershipSlot={...emptySlot(),intent:restored.membershipCode,state:restored.membershipCode?'checking':'empty'};
  this.cardSlot={...emptySlot(),intent:restored.cardCode,state:restored.cardCode?'checking':'empty'};this.candidates=restored.candidates;this.restored=true;
  if(restored.invalidOffer){this.invalidCampaignIntent=true;this.membershipSlot.state='rejected';this.membershipSlot.error='This membership offer is not available. Remove it to continue.';this.options.onInvalidate();}
  if(restored.changedMembership)this.options.onInvalidate();
  this.revalidate();
 }
 setContext(context:EnrollmentOffersContext){
  const planChanged=(this.context.plan||'annual')!==(context.plan||'annual');
  const changed=planChanged||this.context.signedIn!==context.signedIn||this.context.subtotalCents!==context.subtotalCents||JSON.stringify(this.context.slugs)!==JSON.stringify(context.slugs);
  if(planChanged){this.fallbackQuote=null;this.note='';if(this.membershipSlot.intent)this.membershipSlot={...this.membershipSlot,value:null,state:'checking',error:''};this.options.onInvalidate();}
  this.context={...context,slugs:[...context.slugs]};if(this.started&&changed&&!this.disposed)this.revalidate();
 }
 private revalidate(){
  this.generation++;this.cancelRequests();this.candidatePending=new Set(this.candidates);const generation=this.generation;
  for(const [scope,slot] of [['membership',this.membershipSlot],['card',this.cardSlot]] as const){if(slot.intent&&slot.state!=='rejected'&&(scope==='membership'||this.hasCards())){slot.state='checking';slot.error='';void this.validateSlot(scope,slot.intent,generation);}}
  for(const candidate of this.candidates)void this.validateCandidate(candidate,generation);
  if(this.input.trim())this.scheduleEntry();this.emit();
 }
 private async read(key:string,code:string,generation:number){
  this.cancel(key);const controller=new AbortController();this.requests.set(key,controller);const context={...this.context,slugs:[...this.context.slugs]};
  try{const response=await this.options.request(code,context,controller.signal);if(controller.signal.aborted||this.disposed||generation!==this.generation||this.requests.get(key)!==controller)return null;
   const body=response.body as {message?:unknown;quote?:unknown};
   if(!response.ok){const error=new Error(typeof body?.message==='string'?body.message:'This code is not available.') as Error&{quote?:MembershipQuote};if(validEnrollmentMembershipQuote(body?.quote))error.quote=body.quote;throw error;}
   return parseCodeQuote(response.body,code,context,this.now());
  }catch(error){if(controller.signal.aborted||this.disposed||generation!==this.generation||this.requests.get(key)!==controller)return null;throw error;}finally{if(this.requests.get(key)===controller)this.requests.delete(key);}
 }
 private applyMembership(code:string,value:CodeQuote,invalidate:boolean){
  if(invalidate||!sameQuote(this.membershipSlot.value,value))this.options.onInvalidate();
  this.invalidCampaignIntent=false;this.membershipSlot={intent:code,value,state:'valid',error:''};this.fallbackQuote=null;this.persistMembership();this.scheduleExpiry();
 }
 private applyCard(code:string,value:CardOfferQuote,invalidate:boolean){
  if(invalidate||!sameQuote(this.cardSlot.value,value))this.options.onInvalidate();
  this.cardSlot={intent:code,value,state:'valid',error:''};this.persistCard();
 }
 private async validateSlot(scope:'membership'|'card',code:string,generation:number){
  try{const value=await this.read(scope,code,generation);if(!value)return;const slot=scope==='membership'?this.membershipSlot:this.cardSlot;if(slot.intent!==code||slot.state==='rejected')return;
   if(scope==='membership'){if(value.kind==='cards')throw Error('This code no longer applies to membership. Remove it and enter it again.');this.applyMembership(code,value,false);}
   else{if(value.kind!=='cards')throw Error('This code no longer applies to cards. Remove it and enter it again.');this.applyCard(code,value,false);}
  }catch(error){if(this.disposed||generation!==this.generation)return;const slot=scope==='membership'?this.membershipSlot:this.cardSlot;if(slot.intent!==code||slot.state==='rejected')return;slot.value=null;slot.state='failed';slot.error=error instanceof Error?error.message:'We couldn’t check your code. Try again.';if(scope==='membership'&&validEnrollmentMembershipQuote((error as {quote?:unknown})?.quote))this.fallbackQuote=(error as {quote:MembershipQuote}).quote;this.options.onInvalidate();}
  this.emit();
 }
 private async validateCandidate(candidate:EnrollmentOfferCandidate,generation:number){
  const memberChoice=this.membershipChoice,cardChoice=this.cardChoice,key=`candidate:${candidate.origin}:${candidate.code}`;
  try{const value=await this.read(key,candidate.code,generation);if(!value)return;
   if(value.kind==='cards'){
    if(cardChoice!==this.cardChoice||candidate.origin==='legacy'&&!!this.cardSlot.intent)return;
    this.cancel('card');this.applyCard(candidate.code,value,!candidate.previouslyStored);this.note=`${candidate.code} applied to cards only.`;
    if(this.storage&&this.membershipSlot.intent!==candidate.code)try{if(normalized(this.storage.getItem(enrollmentReferralKey(this.options.mode)))===candidate.code)saveEnrollmentReferral(this.storage,this.options.mode,'');}catch{}
    this.syncUrl();
   }else if(memberChoice===this.membershipChoice){
    if(candidate.policy==='conflict'&&this.membershipSlot.intent&&this.membershipSlot.intent!==candidate.code){this.conflict=`Choose ${this.membershipSlot.intent} or ${candidate.code}. Membership offers cannot be combined. Enter one code, or remove the membership offer to continue.`;this.options.onInvalidate();}
    else if(candidate.policy!=='ignore'){
     const replaced=this.membershipSlot.intent&&this.membershipSlot.intent!==candidate.code;this.cancel('membership');this.applyMembership(candidate.code,value,!candidate.previouslyStored||!!replaced);this.conflict='';this.note=replaced?`${candidate.code} replaced the previous membership offer.`:`${candidate.code} applied to membership.`;this.syncUrl();
    }
   }
  }catch(error){if(this.disposed||generation!==this.generation)return;if(memberChoice!==this.membershipChoice&&cardChoice!==this.cardChoice)return;if(!this.input.trim()){this.input=candidate.code;this.inputError=error instanceof Error?error.message:'We couldn’t check your code. Try again.';}this.options.onInvalidate();}
  finally{if(generation===this.generation){this.candidatePending.delete(candidate);this.candidates=this.candidates.filter(item=>item!==candidate);this.emit();}}
 }
 change=(value:string)=>{this.cancel('entry');if(this.entryTimer)clearTimeout(this.entryTimer);this.input=value.toUpperCase().slice(0,32);this.inputError='';this.note='';this.options.onInvalidate();this.scheduleEntry();this.emit();};
 private scheduleEntry(){if(this.entryTimer)clearTimeout(this.entryTimer);if(!this.input.trim())return;this.entryTimer=setTimeout(()=>{this.entryTimer=null;void this.validateEntry();},this.debounceMs);}
 private async validateEntry(){
  const code=normalized(this.input),generation=this.generation;if(!code)return;this.inputError='';this.emit();
  try{const value=await this.read('entry',code,generation);if(!value||normalized(this.input)!==code)return;
   if(value.kind==='cards'){this.cardChoice++;this.cancel('card');this.applyCard(code,value,true);this.note=this.membershipSlot.intent?`${code} applied to cards only. Your membership code is unchanged.`:`${code} applied to cards only.`;}
   else{const previous=this.membershipSlot.intent;this.membershipChoice++;this.cancel('membership');this.applyMembership(code,value,true);this.conflict='';this.note=previous&&previous!==code?`${code} replaced ${previous} for membership. Card promotions are unchanged.`:value.kind==='membership-campaign'&&value.requiresSignIn?`${code} selected. Eligibility is confirmed after sign-in.`:`${code} applied to your first-year membership.`;}
   this.input='';this.inputError='';this.syncUrl();
  }catch(error){if(this.disposed||generation!==this.generation||normalized(this.input)!==code)return;this.inputError=error instanceof Error?error.message:'We couldn’t check your code. Try again.';this.options.onInvalidate();}
  this.emit();
 }
 retry=()=>{this.inputError='';if(this.input.trim()){if(this.entryTimer)clearTimeout(this.entryTimer);this.entryTimer=null;void this.validateEntry();}else this.revalidate();};
 discardInput=()=>{this.cancel('entry');if(this.entryTimer)clearTimeout(this.entryTimer);this.entryTimer=null;this.input='';this.inputError='';this.note='';this.options.onInvalidate();this.emit();};
 removeMembership=()=>{const code=this.membershipSlot.intent;this.membershipChoice++;this.cancel('membership');if(this.expiryTimer)clearTimeout(this.expiryTimer);this.expiryTimer=null;this.membershipSlot=emptySlot();this.invalidCampaignIntent=false;this.conflict='';if(normalized(this.input)===code){this.cancel('entry');this.input='';this.inputError='';}this.note='Membership code removed. Review the current price before continuing.';this.persistMembership();this.syncUrl();this.options.onInvalidate();this.emit();};
 removeCard=()=>{const code=this.cardSlot.intent;this.cardChoice++;this.cancel('card');this.cardSlot=emptySlot();if(normalized(this.input)===code){this.cancel('entry');this.input='';this.inputError='';}this.note='Card promotion removed.';this.persistCard();this.syncUrl();this.options.onInvalidate();this.emit();};
 rejectMembership=(message:string,quote?:MembershipQuote)=>{this.cancel('membership');if(this.expiryTimer)clearTimeout(this.expiryTimer);this.expiryTimer=null;this.membershipSlot.value=null;this.membershipSlot.state=this.membershipSlot.intent?'rejected':'empty';this.membershipSlot.error=this.membershipSlot.intent?message:'';this.note=message;this.fallbackQuote=validEnrollmentMembershipQuote(quote)?quote:null;this.options.onInvalidate();this.emit();};
 private scheduleExpiry(){if(this.expiryTimer)clearTimeout(this.expiryTimer);const expiry=this.membershipSlot.value?.expiresAt;if(!expiry)return;const check=()=>{if(this.now()>=expiry){this.rejectMembership('This membership offer has expired. Remove it to continue on the current terms.',membershipQuote(0,this.now(),this.context.plan||'annual'));return;}this.expiryTimer=setTimeout(check,Math.min(2147483647,expiry-this.now()));};check();}
 dispose(){this.disposed=true;this.generation++;this.cancelRequests();if(this.expiryTimer)clearTimeout(this.expiryTimer);this.expiryTimer=null;}
}
