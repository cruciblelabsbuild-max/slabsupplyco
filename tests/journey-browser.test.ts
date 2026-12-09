import {test} from 'node:test';
import assert from 'node:assert/strict';
test('visit and ad survive an OAuth tab return; QA is separate and does not enable Meta browser reporting',async()=>{
 const keys=['window','document','navigator','sessionStorage'];const old=keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)] as const);const jar=new Map<string,string>(),storage=new Map<string,string>();
 try{
 Object.defineProperty(globalThis,'window',{configurable:true,value:{location:new URL('https://www.slabsupply.co/?utm_source=fb&utm_medium=paid_social&utm_content=120253355137500758')}});
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{doNotTrack:'0',userAgent:'iPhone'}});
 Object.defineProperty(globalThis,'document',{configurable:true,value:{get cookie(){return [...jar].map(([k,v])=>k+'='+v).join('; ');},set cookie(v:string){const [pair]=v.split(';'),at=pair.indexOf('=');jar.set(pair.slice(0,at),pair.slice(at+1));},referrer:'',visibilityState:'visible'}});
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:(k:string)=>storage.get(k)||null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)}});
 const {usageSession}=await import('../lib/usage-client');const {browserTrackingBlocked}=await import('../lib/meta/client');
 const first=usageSession();assert.equal(first?.attribution?.ad,'120253355137500758');assert.equal(first?.attribution?.device,'mobile');
 storage.clear();window.location.href='https://www.slabsupply.co/join';const afterAuth=usageSession();assert.equal(afterAuth?.session,first?.session);assert.equal(afterAuth?.attribution?.ad,first?.attribution?.ad);
 jar.set('ssc_analytics_exclude','1');
 // The exclusion cookie is shared with the pixel; a signed QA marker permits only first-party test measurement.
 const {analyticsExclusionCookie}=await import('../lib/meta/core');jar.set(analyticsExclusionCookie,'1');assert.equal(usageSession(),null);
 jar.set('ssc_measurement_test','00000000-0000-4000-8000-000000000004');const qa=usageSession();assert.ok(qa);assert.notEqual(qa.session,first?.session);assert.equal(browserTrackingBlocked(),true);
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{doNotTrack:'1',userAgent:'iPhone'}});assert.equal(usageSession(),null);
 }finally{for(const [key,descriptor] of old){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}}
});

test('current creative tags, QR campaigns and direct visits keep first-touch attribution after navigation and storage loss',async()=>{
 const keys=['window','document','navigator','sessionStorage'];const old=keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)] as const);const jar=new Map<string,string>(),storage=new Map<string,string>();
 try{
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{doNotTrack:'0',userAgent:'iPhone'}});
 Object.defineProperty(globalThis,'document',{configurable:true,value:{get cookie(){return [...jar].map(([k,v])=>k+'='+v).join('; ');},set cookie(v:string){const [pair]=v.split(';'),at=pair.indexOf('=');jar.set(pair.slice(0,at),pair.slice(at+1));},referrer:'',visibilityState:'visible'}});
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:(k:string)=>storage.get(k)||null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)}});
 const {usageSession}=await import('../lib/usage-client');const {journeySource}=await import('../lib/analytics-journey-core');
 const cases=[...['vintage-lightning-evergreen-square','collect-more-spend-less-homepage-trio-square','it-had-to-be-a-charizard-evergreen-square'].map(ad=>({source:'meta',medium:'paid_social',campaign:'slab_supply_launch_2026',ad,kind:'meta'})),{source:'tiktok',medium:'paid_social',campaign:'tiktok_launch',ad:'what-99-gets-you',kind:'tiktok'},{source:'www.tiktok.com',medium:'',campaign:'',ad:'',kind:'tiktok'},{source:'card_show',medium:'qr',campaign:'nyc_dec_2026',ad:'pocket_card',kind:'qr'},{source:'',medium:'',campaign:'',ad:'',kind:'direct'}];
 for(const [i,c] of cases.entries()){
 jar.clear();storage.clear();jar.set('ssc_measurement_test',`00000000-0000-4000-8000-${String(i+10).padStart(12,'0')}`);
 const url=new URL('https://www.slabsupply.co/');for(const [key,value] of Object.entries({utm_source:c.source,utm_medium:c.medium,utm_campaign:c.campaign,utm_content:c.ad}))if(value)url.searchParams.set(key,value);
 Object.defineProperty(globalThis,'window',{configurable:true,value:{location:url}});
 const first=usageSession();assert.ok(first);assert.equal(journeySource(first.attribution!).sourceKind,c.kind);
 storage.clear();window.location.href='https://www.slabsupply.co/join';const returned=usageSession();assert.equal(returned?.session,first.session);assert.deepEqual(returned?.attribution,first.attribution);assert.equal(returned?.attribution?.campaign,c.campaign);
 }
 }finally{for(const [key,descriptor] of old){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}}
});
