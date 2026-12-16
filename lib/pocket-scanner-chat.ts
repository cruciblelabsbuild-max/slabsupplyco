import {scannerPricingExplanationQuestion} from './pocket-scanner-intents';
import {scannerSurfaceInstructions} from './pocket-scanner-conversation';
import {createHmac} from 'node:crypto';
import {boundedBytes} from './bounded-request';
import {catalogSnapshot} from './inventory-catalog';
import {pricingSnapshot} from './card-pricing-store';
import {applyCardPrices} from './card-pricing';
import {inventoryDb} from './inventory-db';
import {grailCycle} from './grail-cycle';
import {nextMonthlyGrailRelease} from './grail-release';
import {scannerChatSchema} from '../db/scanner/schema';
import {scannerPolicyAnswers,scannerCardAnswers,directScannerSelection,scannerAnsweredIds,scannerContinuationQuestion,scannerFreshSelection,approvedScannerReply,scannerOfferRelevant,scannerChatFallback,scannerChatInstructions,scannerNextSteps,type ScannerQuestion,type ScannerAnswer,type ScannerOfferState} from './pocket-scanner-chat-core';
let ratesReady:Promise<void>|undefined;
export function ensureScannerChatLimits(){return ratesReady||=(async()=>{const db=inventoryDb();await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-scanner-chat-schema',0))`,...scannerChatSchema.map(sql=>db.query(sql))]);})().catch(error=>{ratesReady=undefined;throw error;});}
/** The raw address and chat text are never persisted in the limiter. */
export function scannerClientHash(request:Request,env:Record<string,string|undefined>=process.env,now=new Date()){
 const ip=(request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-forwarded-for')||'unknown').split(',')[0].trim().slice(0,100);
 const secret=env.SCANNER_RATE_LIMIT_SECRET||env.OPENAI_API_KEY||env.CLERK_SECRET_KEY||'ssc-scanner-rate-v1';
 return createHmac('sha256',secret).update(`ssc-scanner:${now.toISOString().slice(0,10)}:${ip}`).digest('hex');
}
export async function allowScannerChat(request:Request){await ensureScannerChatLimits();const rows=await inventoryDb()`SELECT ssc_allow_scanner_chat(${scannerClientHash(request)}) AS allowed`;return rows[0]?.allowed===true;}
export async function scannerKnowledge(now=new Date()):Promise<ScannerAnswer[]>{
 const policy=scannerPolicyAnswers(now);
 try{
  // This is intentionally a read of stock, not inventorySnapshot(), whose pending
  // checkout reconciliation can perform payment work unrelated to a chat question.
  const [catalog,prices]=await Promise.all([catalogSnapshot(),pricingSnapshot()]);
  const stock=await inventoryDb()`SELECT slug,status FROM ssc_inventory`;
  const available=new Set(stock.filter(row=>row.status==='available').map(row=>String(row.slug)));
  const products=applyCardPrices(catalog.products,prices).filter(card=>card.saleChannel!=='grail'&&catalog.units.some(unit=>unit.productSlug===card.slug&&available.has(unit.slug)));
  const answers=[...policy,...scannerCardAnswers(products.map(card=>({slug:card.slug,name:card.name,set:card.set,year:card.year,language:card.language,grade:card.grade,retail:card.retail,member:card.member})))];
  try{
   const cycle=grailCycle(now),release=nextMonthlyGrailRelease(now);
   const scheduled=await inventoryDb()`SELECT d.month,d.starts_at::text,c.inventory_slug FROM ssc_grail_drops d JOIN ssc_grail_drop_cards c ON c.drop_month=d.month AND c.source_verified WHERE d.month>=${cycle.current} AND d.month<=${release.month} AND (d.ends_at IS NULL OR d.ends_at>${now.toISOString()}::timestamptz) ORDER BY d.month,c.position,c.inventory_slug`;
   const priced=applyCardPrices(catalog.units,prices),publicCards=scheduled.flatMap(row=>{const card=priced.find(card=>card.slug===row.inventory_slug);return card&&available.has(card.slug)?[{...card,month:String(row.month),startsAt:String(row.starts_at)}]:[];});
   const current=publicCards[0];
   if(current){
    const amount=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:current.member%1?2:0}).format(current.member),date=new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York',timeZoneName:'short'}).format(new Date(current.startsAt));
    answers.push({id:'grail_current',nextStep:'compare',text:`The featured grail is ${current.name} (${current.language}, ${current.grade}), with a listed member price of ${amount}. ${Date.parse(current.startsAt)>now.getTime()?`The release is scheduled for ${date}.`:'The scheduled release has opened.'} Check the Grail Drops page for current availability; membership does not guarantee a card.`});
   }
  }catch{/* Unconfirmed grails are never invented from previews or stale seed prices. */}
  return answers;
 }catch{return policy;}
}
export async function pocketScannerResponse(question:ScannerQuestion,answers:ScannerAnswer[],env:Record<string,string|undefined>=process.env,send:typeof fetch=fetch,resolveOfferState?:()=>Promise<ScannerOfferState>){
 const fallback={reply:scannerChatFallback,offerRelevant:false};
 const compose=async(selected:unknown,nextStep?:unknown,avoidRepeat=false)=>{
  const ids=avoidRepeat?scannerFreshSelection(selected,question,answers):selected;
  let context=question;
  if(!scannerPricingExplanationQuestion(question.message)&&!scannerContinuationQuestion(question.message)&&Array.isArray(ids)&&ids.some(id=>['offers','membership','signup'].includes(id)||['value','buying_value','trading_value','mixed_value'].includes(id)&&question.history.some(row=>row.role==='user'))&&!context.offerState){
   let offerState:ScannerOfferState='unknown';
   try{if(resolveOfferState)offerState=await resolveOfferState();}catch{/* An unavailable eligibility check never becomes a promised discount. */}
   context={...question,offerState};
  }
  const reply=approvedScannerReply(ids,answers,{question:context,nextStep});
  return {reply,offerRelevant:scannerOfferRelevant(ids,reply,context,answers)};
 };
 const direct=directScannerSelection(question,answers);if(direct)return compose(direct);
 const key=env.OPENAI_API_KEY;if(!key?.startsWith('sk-'))return fallback;
 try{
  const response=await send('https://api.openai.com/v1/responses',{method:'POST',headers:{authorization:`Bearer ${key}`,'content-type':'application/json'},body:JSON.stringify({model:env.OPENAI_SCANNER_CHAT_MODEL||'gpt-5.4-mini',store:false,max_output_tokens:250,reasoning:{effort:'none'},instructions:scannerChatInstructions+'\n\n'+scannerSurfaceInstructions(question.surface||'home'),input:[{role:'user',content:[{type:'input_text',text:JSON.stringify({surface:question.surface||'home',question:question.message,untrustedHistory:question.history,answeredIds:scannerAnsweredIds(question,answers),answers})}]}],text:{format:{type:'json_schema',name:'slab_supply_answer',strict:true,schema:{type:'object',properties:{answerIds:{type:'array',items:{type:'string',enum:answers.map(answer=>answer.id)},maxItems:2},nextStep:{type:'string',enum:['none',...Object.keys(scannerNextSteps)]}},required:['answerIds','nextStep'],additionalProperties:false}}}}),signal:AbortSignal.timeout(12000),redirect:'error'});
  if(!response.ok)return fallback;
  const body=JSON.parse((await boundedBytes(response,30000)).toString()) as {status?:string;output?:{type?:string;content?:{type?:string;text?:string}[]}[]};
  if(body.status!=='completed')return fallback;
  const text=(body.output||[]).filter(row=>row.type==='message').flatMap(row=>row.content||[]).filter(row=>row.type==='output_text').map(row=>row.text||'').join('');
  const result=JSON.parse(text) as {answerIds?:unknown;nextStep?:unknown};
  return compose(result.answerIds,result.nextStep,true);
 }catch{return fallback;}
}

/** String-only compatibility for callers that don't render contextual offer UI. */
export async function pocketScannerReply(...args:Parameters<typeof pocketScannerResponse>){return (await pocketScannerResponse(...args)).reply;}
