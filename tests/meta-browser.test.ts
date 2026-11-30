import {test} from 'node:test';
import assert from 'node:assert/strict';
test('pixel disables automatic history tracking before loading, deduplicates events, and blocks private paths and privacy opt-out',async()=>{
 const old=Object.fromEntries(['window','document','navigator'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 let cookies='',scripts=0;
 try{
  Object.defineProperty(globalThis,'window',{configurable:true,value:{location:new URL('https://www.slabsupply.co/shop')}});
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{doNotTrack:'0'}});
  Object.defineProperty(globalThis,'document',{configurable:true,value:{get cookie(){return cookies;},set cookie(value:string){cookies=value;},referrer:'',visibilityState:'visible',createElement(){return {};},head:{appendChild(){assert.equal(window.fbq?.disablePushState,true);scripts++;}}}});
  const {enableMeta,trackMeta}=await import('../lib/meta/client');
  enableMeta('2237922313734815');assert.equal(scripts,1);
  trackMeta('PageView',{},'same-event');trackMeta('PageView',{},'same-event');
  const count=()=>window.fbq!.queue.filter(row=>row[0]==='trackSingle').length;
  assert.equal(count(),1);
  Object.defineProperty(window,'location',{value:new URL('https://www.slabsupply.co/account/profile?private=value')});
  trackMeta('PageView',{},'private');assert.equal(count(),1);
  Object.defineProperty(window,'location',{value:new URL('https://www.slabsupply.co/shop')});
  cookies='ssc_ads_opt_out=1';trackMeta('AddToCart',{},'opted-out');assert.equal(count(),1);
  cookies='';Object.defineProperty(globalThis,'navigator',{configurable:true,value:{globalPrivacyControl:true}});trackMeta('PageView',{},'gpc');assert.equal(count(),1);
 }finally{for(const key of ['window','document','navigator']){const descriptor=old[key];if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}}
});
