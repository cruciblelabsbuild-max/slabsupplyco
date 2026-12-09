export const verifiedMetaAds:Record<string,{name:string;accountId:string;adsetId?:string;campaign?:string;creative?:string;landing?:string}>={
 '120253355137500758':{name:'Ongoing website promotion ad',accountId:'669782373955494'},
 '120253355137510758':{name:'Ongoing website promotion ad',accountId:'669782373955494'},
 '120253355137470758':{name:'Ongoing website promotion ad',accountId:'669782373955494'},
 '120253413067880758':{name:'Vintage Lightning',accountId:'669782373955494'},
 '120253412974710758':{name:'Collect More. Spend Less.',accountId:'669782373955494'},
 '120253413093640758':{name:'Charizard · Traffic',accountId:'669782373955494'},
};
export const membershipSalesAdId='120253493965250758';
verifiedMetaAds[membershipSalesAdId]={name:'Charizard · Membership Sales',accountId:'669782373955494',adsetId:'120253493965240758',campaign:'slab_supply_memberships_2026',creative:'it-had-to-be-a-charizard',landing:'/membership'};
export type JourneyMetrics={visits:number;landings:number;details:number;signupViews:number;entryClicks:number;missingRecords:number;joins:number;clicks:number;authRequired:number;authCompleted:number;checkouts:number;memberships:number;cardViews:number;bags:number;cardCheckouts:number;cardPurchases:number;historical:number};
export const emptyJourneyMetrics=():JourneyMetrics=>({visits:0,landings:0,details:0,signupViews:0,entryClicks:0,missingRecords:0,joins:0,clicks:0,authRequired:0,authCompleted:0,checkouts:0,memberships:0,cardViews:0,bags:0,cardCheckouts:0,cardPurchases:0,historical:0});
const launchMetaCreativeAds:Readonly<Record<string,string>>={
 'vintage-lightning-evergreen-square':'120253413067880758',
 'collect-more-spend-less-homepage-trio-square':'120253412974710758',
 'it-had-to-be-a-charizard-evergreen-square':'120253413093640758',
};
type SavedAdAttribution={source:string;medium:string;campaign?:string;ad:string};
/** Resolve saved creative tags at report time; retain their original visit and payment links. */
export function resolveMetaAdId(row:SavedAdAttribution){
 if(/^(meta|fb|ig|facebook|instagram)$/i.test(row.source)&&/^(paid_social|paid-social|paid|cpc|ppc)$/i.test(row.medium)&&Object.hasOwn(verifiedMetaAds,row.ad))return row.ad;
 if(row.source!=='meta'||row.medium!=='paid_social')return '';
 if(row.campaign==='slab_supply_memberships_2026'&&row.ad==='it-had-to-be-a-charizard')return membershipSalesAdId;
 if(row.campaign==='slab_supply_launch_2026'&&Object.hasOwn(launchMetaCreativeAds,row.ad))return launchMetaCreativeAds[row.ad];
 return '';
}
export function paidMetaAttribution(row:SavedAdAttribution){return Boolean(resolveMetaAdId(row));}
/** A TikTok referrer establishes the platform, not whether the visit was paid. */
export function tiktokAttribution(row:Pick<SavedAdAttribution,'source'>){return /^(?:tiktok|(?:[a-z0-9-]+\.)*tiktok\.com)$/i.test(row.source.trim());}
export function paidTikTokAttribution(row:SavedAdAttribution){return tiktokAttribution(row)&&/^(paid_social|paid-social|paid|cpc|ppc|cpm)$/i.test(row.medium);}
export type JourneySegment=JourneyMetrics&{source:string;sourceKind:JourneySourceKind;sourceLabel:string;medium:string;campaign:string;ad:string;adName:string;paidMeta:boolean;paidTikTok?:boolean;device:string;qaRun:string|null};
export type JourneyFilter={traffic:'all'|'meta'|'tiktok'|'tiktok-paid'|'qa';ad:string};
export function journeyMatches(row:{paidMeta:boolean;paidTikTok?:boolean;sourceKind?:JourneySourceKind;ad:string;qaRun:string|null},filter:JourneyFilter){
 const traffic=filter.traffic==='qa'?!!row.qaRun:!row.qaRun&&(filter.traffic==='all'||filter.traffic==='meta'&&row.paidMeta||filter.traffic==='tiktok'&&row.sourceKind==='tiktok'||filter.traffic==='tiktok-paid'&&row.paidTikTok===true);
 const ad=!filter.ad||(filter.ad.startsWith('tiktok:')?row.sourceKind==='tiktok'&&row.ad===filter.ad.slice(7):row.paidMeta&&row.ad===filter.ad);
 return traffic&&ad;
}
export function journeySummary(segments:JourneySegment[],filter:JourneyFilter){
 const total=emptyJourneyMetrics(),sources=new Map<string,JourneySegment>();
 for(const row of segments.filter(row=>journeyMatches(row,filter))){
  const key=JSON.stringify([row.sourceKind,row.source,row.medium,row.campaign,row.ad,row.device,row.qaRun]);
  const group=sources.get(key)||{...row,...emptyJourneyMetrics()};
  for(const k of Object.keys(total) as (keyof JourneyMetrics)[]){total[k]+=row[k];group[k]+=row[k];}
  sources.set(key,group);
 }
 return {total,sources:[...sources.values()].sort((a,b)=>b.visits-a.visits)};
}
export function analyticsPageLabel(path:string){return ({'/':'Homepage','/membership':'Membership details','/join':'Join','/checkout':'Bag page','/sign-in':'Sign-in','/sign-up':'Create account','/shop':'Member deals','/drops':'Grail drops','/membership/welcome':'Membership confirmation'} as Record<string,string>)[path]||path;}
export type JourneySourceKind='meta'|'tiktok'|'qr'|'known'|'direct'|'historical';
export function journeySource(actual:SavedAdAttribution,historical=false){
 const ad=resolveMetaAdId(actual);
 if(historical)return {sourceKind:'historical' as const,sourceLabel:'Historical — attribution unavailable',ad:'',adName:'',paidMeta:false};
 if(ad)return {sourceKind:'meta' as const,sourceLabel:'Meta ads',ad,adName:verifiedMetaAds[ad].name,paidMeta:true};
 if(tiktokAttribution(actual)){
  const paid=paidTikTokAttribution(actual),creative=actual.ad&&!/[{}]/.test(actual.ad)&&!/^__[A-Z0-9_]+__$/.test(actual.ad)?actual.ad:'';
  return {sourceKind:'tiktok' as const,sourceLabel:paid?'TikTok ads':'TikTok · source only',ad:creative,adName:creative?`TikTok · ${creative}`:'',paidMeta:false,paidTikTok:paid};
 }
 if(/^(card_show|card-show|cardshow)$/i.test(actual.source)&&actual.medium==='qr')return {sourceKind:'qr' as const,sourceLabel:'Card-show QR',ad:'',adName:'',paidMeta:false};
 if(actual.source&&!/^(direct|unknown|unattributed)$/i.test(actual.source))return {sourceKind:'known' as const,sourceLabel:actual.source,ad:'',adName:'',paidMeta:false};
 return {sourceKind:'direct' as const,sourceLabel:'Direct / unknown',ad:'',adName:'',paidMeta:false};
}
export const membershipJourneyStages=[['landings','Landing page'],['details','Membership details viewed'],['entryClicks','Become a member clicked'],['signupViews','Signup / membership-in-bag viewed'],['clicks','Signup action clicked'],['authCompleted','Sign-in completed, when required'],['checkouts','Membership Stripe checkout created'],['memberships','First paid membership']] as const;
export type MembershipJourneyStep=typeof membershipJourneyStages[number][0];
export type MembershipJourneyStepFilter='all'|MembershipJourneyStep;
/** Match the recorded action, even when a visit later progressed further. Never infer skipped steps. */
export function journeyReachedMembershipStep(row:{metrics:JourneyMetrics},step:MembershipJourneyStepFilter){return step==='all'||row.metrics[step]>0;}
export const membershipSalesStages=[['landings','Membership landing'],['entryClicks','Become a member clicked'],['clicks','Signup started'],['authCompleted','Sign-in completed, when required'],['checkouts','Membership Stripe checkout'],['memberships','First paid membership']] as const;
export function membershipProgress(rows:readonly {metrics:JourneyMetrics;landing?:string}[],sales=false){
 const stages=sales?membershipSalesStages.filter(([key])=>key!=='authCompleted'||rows.some(r=>r.metrics.authRequired>0)):membershipJourneyStages;
 const reached=(row:typeof rows[number],key:keyof JourneyMetrics)=>row.metrics[key]>0&&(!sales||key!=='landings'||row.landing==='/membership');
 return stages.map(([key,label],i)=>{
  const count=rows.filter(r=>reached(r,key)).length,previousKey=i?stages[i-1][0]:null;
  const eligible=key==='authCompleted'?rows.filter(r=>r.metrics.authRequired>0):previousKey?rows.filter(r=>reached(r,sales&&previousKey==='authCompleted'?'clicks':previousKey)):rows;
  const progressed=eligible.filter(r=>reached(r,key)).length;
  return {key,label,count,visitPercent:rows.length?Math.round(count/rows.length*100):0,progressPercent:eligible.length?Math.round(progressed/eligible.length*100):null,denominator:eligible.length,progressed};
 });
}
export type JourneyStep={event:string;path:string;at:string;intent?:string};
export function membershipStepLabel(step:JourneyStep){
 if(step.event==='page_view')return step.path.startsWith('/shop/')?'Card detail':analyticsPageLabel(step.path);
 if(step.event==='membership_details_view')return 'Membership details';
 if(step.event==='membership_summary_view')return step.path==='/checkout'?'Membership in bag':'Join';
 if(step.event==='membership_cta_click')return 'Join button';
 if(step.event==='signup_start'&&(step.intent==='membership'||step.path==='/join'))return 'Signup action';
 if(step.event==='auth_required'&&step.intent==='membership')return 'Sign-in required';
 if(step.event==='auth_complete'&&step.intent==='membership')return 'Sign-in completed';
 return ({membership_checkout:'Membership Stripe checkout',membership_paid:'First paid membership',card_checkout:'Card-only checkout',card_paid:'Card purchase',bag_add:'Added to bag'} as Record<string,string>)[step.event]||'';
}
export function journeySequence(steps:JourneyStep[],fallback:string[]){const labels=(steps.length?steps.map(membershipStepLabel):fallback.map(analyticsPageLabel)).filter(Boolean);return labels.filter((s,i)=>i===0||s!==labels[i-1]);}
export function journeyStop(m:JourneyMetrics,active:boolean){
 if(m.memberships)return 'First paid membership';if(m.cardPurchases)return 'Card purchase completed';if(active)return 'Still active';
 if(m.checkouts)return 'Stopped before membership payment';
 if(m.authRequired&&!m.authCompleted)return 'Stopped before sign-in completed';
 if(m.authCompleted||m.clicks)return 'Stopped before membership checkout';
 if(m.signupViews)return 'Stopped before signup action';
 if(m.entryClicks)return 'Signup page not recorded';
 if(m.details)return 'Stopped before signup';
 return 'No membership step recorded';
}
