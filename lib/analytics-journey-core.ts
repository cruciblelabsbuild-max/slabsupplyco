export const verifiedMetaAds:Record<string,{name:string;accountId:string}>={
 '120253355137500758':{name:'Ongoing website promotion ad',accountId:'669782373955494'},
 '120253355137510758':{name:'Ongoing website promotion ad',accountId:'669782373955494'},
 '120253355137470758':{name:'Ongoing website promotion ad',accountId:'669782373955494'},
 '120253413067880758':{name:'Vintage Lightning',accountId:'669782373955494'},
 '120253412974710758':{name:'Collect More. Spend Less.',accountId:'669782373955494'},
 '120253413093640758':{name:'It Had to Be a Charizard',accountId:'669782373955494'},
};
export type JourneyMetrics={visits:number;joins:number;clicks:number;authRequired:number;authCompleted:number;checkouts:number;memberships:number;cardViews:number;bags:number;cardCheckouts:number;cardPurchases:number;historical:number};
export const emptyJourneyMetrics=():JourneyMetrics=>({visits:0,joins:0,clicks:0,authRequired:0,authCompleted:0,checkouts:0,memberships:0,cardViews:0,bags:0,cardCheckouts:0,cardPurchases:0,historical:0});
const launchMetaCreativeAds:Readonly<Record<string,string>>={
 'vintage-lightning-evergreen-square':'120253413067880758',
 'collect-more-spend-less-homepage-trio-square':'120253412974710758',
 'it-had-to-be-a-charizard-evergreen-square':'120253413093640758',
};
type SavedAdAttribution={source:string;medium:string;campaign?:string;ad:string};
/** Resolve saved creative tags at report time; retain their original visit and payment links. */
export function resolveMetaAdId(row:SavedAdAttribution){
 if(row.source==='meta'&&row.medium==='paid_social'&&row.campaign==='slab_supply_launch_2026'&&Object.hasOwn(launchMetaCreativeAds,row.ad))return launchMetaCreativeAds[row.ad];
 return /^(meta|fb|ig|facebook|instagram)$/i.test(row.source)&&/^(paid_social|paid-social|paid|cpc|ppc)$/i.test(row.medium)&&Object.hasOwn(verifiedMetaAds,row.ad)?row.ad:'';
}
export function paidMetaAttribution(row:SavedAdAttribution){return Boolean(resolveMetaAdId(row));}
export type JourneySegment=JourneyMetrics&{source:string;medium:string;campaign:string;ad:string;adName:string;paidMeta:boolean;device:string;qaRun:string|null};
export type JourneyFilter={traffic:'all'|'meta'|'qa';ad:string};
export function journeyMatches(row:{paidMeta:boolean;ad:string;qaRun:string|null},filter:JourneyFilter){return (filter.traffic==='qa'?!!row.qaRun:!row.qaRun&&(filter.traffic==='all'||row.paidMeta))&&(!filter.ad||row.ad===filter.ad);}
export function journeySummary(segments:JourneySegment[],filter:JourneyFilter){
 const total=emptyJourneyMetrics(),sources=new Map<string,JourneySegment>();
 for(const row of segments.filter(row=>journeyMatches(row,filter))){
  const key=JSON.stringify([row.source,row.medium,row.campaign,row.ad,row.device,row.qaRun]);
  const group=sources.get(key)||{...row,...emptyJourneyMetrics()};
  for(const k of Object.keys(total) as (keyof JourneyMetrics)[]){total[k]+=row[k];group[k]+=row[k];}
  sources.set(key,group);
 }
 return {total,sources:[...sources.values()].sort((a,b)=>b.visits-a.visits)};
}
export function analyticsPageLabel(path:string){return path==='/checkout'?'Bag page':path;}
