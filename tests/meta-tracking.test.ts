import {test} from 'node:test';
import assert from 'node:assert/strict';
import {metaPageAllowed,excludedProfile,privacyBlocked,purchaseDetails,cookiePresent} from '../lib/meta/core';
import {landingAttribution,cleanAttribution} from '../lib/attribution';
import {conversionEvent,matchingContext} from '../lib/meta/server';
const now=Date.now(),session={id:'cs_live_private',livemode:true,created:Math.floor(now/1000)-60,status:'complete',payment_status:'paid',currency:'usd',amount_total:9900,client_reference_id:'user_one',metadata:{clerk_user_id:'user_one',phase:'live',membership:'founding-annual',kind:'membership-v2'}};
test('pixel loads only on public production paths without auth, checkout, email or account tokens',()=>{
 for(const path of ['/','/shop','/shop/pikachu-psa-10','/drops','/join?ref=ABC','/?utm_source=facebook&utm_content=123&fbclid=real-click'])assert.equal(metaPageAllowed('https://www.slabsupply.co'+path),true,path);
 for(const path of ['/trade-admin','/account/profile','/sign-in','/membership/welcome?session_id=cs_live_private','/checkout?session_id=private','/join?email=one@example.com','/join#/sso-callback','/?unknown=private'])assert.equal(metaPageAllowed('https://www.slabsupply.co'+path),false,path);
 assert.equal(metaPageAllowed('https://preview.vercel.app/'),false);assert.equal(metaPageAllowed('http://localhost:4317/'),false);assert.equal(metaPageAllowed('invalid'),false);
});
test('admin and known QA profiles plus explicit browser privacy signals are excluded',()=>{
 const user={privateMetadata:{},primaryEmailAddressId:'email',emailAddresses:[{id:'email',emailAddress:'customer@example.com',verification:{status:'verified'}}]};
 assert.equal(excludedProfile(user),false);assert.equal(excludedProfile({...user,privateMetadata:{tradeAdmin:true}}),true);assert.equal(excludedProfile({...user,privateMetadata:{analyticsExcluded:true}}),true);
 for(const email of ['jonathan.br.garcia@gmail.com','cruciblelabs.build@gmail.com'])assert.equal(excludedProfile({...user,emailAddresses:[{...user.emailAddresses[0],emailAddress:email}]}),true);
 assert.equal(privacyBlocked(new Headers({'sec-gpc':'1'})),true);assert.equal(privacyBlocked(new Headers({'dnt':'1'})),true);assert.equal(privacyBlocked(new Headers()),false);assert.equal(cookiePresent('other=1; ssc_ads_opt_out=1','ssc_ads_opt_out'),true);
});
test('attribution retains ad identifiers without retaining the full URL or private form data',()=>{
 const a=landingAttribution('https://www.slabsupply.co/shop?utm_source=facebook&utm_medium=paid_social&utm_campaign=holiday&utm_content=123&utm_term=456&email=private@example.com','https://l.facebook.com/','mobile');
 assert.deepEqual(a,{source:'facebook',medium:'paid_social',campaign:'holiday',ad:'123',adset:'456',landing:'/shop',device:'mobile'});
 assert.equal(landingAttribution('https://www.slabsupply.co/?fbclid=click','','desktop').source,'facebook');assert.equal(landingAttribution('https://www.slabsupply.co/','https://www.slabsupply.co/join','desktop').source,'direct');
 assert.equal(cleanAttribution({ad:'x'.repeat(121),campaign:'private@example.com',landing:'/?email=private'}).ad,'');assert.equal(cleanAttribution({campaign:'private@example.com',landing:'/?email=private'}).landing,'/');
});
test('purchase events require live, successful, owned, recent verified payments',()=>{
 assert.equal(purchaseDetails(session,'user_one',now)?.value,99);
 for(const patch of [{livemode:false},{status:'open'},{payment_status:'unpaid'},{amount_total:0},{amount_total:-1},{currency:'eur'},{client_reference_id:'other'},{created:0},{metadata:{...session.metadata,phase:'test'}},{metadata:{...session.metadata,clerk_user_id:'other'}}])assert.equal(purchaseDetails({...session,...patch},'user_one',now),null,JSON.stringify(patch));
});
test('conversion payloads have stable deduplication IDs and never include payment tokens or email',()=>{
 const context=matchingContext(new Headers({'user-agent':'Browser','cookie':'_fbp=fb.1.1700000000000.random; _fbc=fb.1.1700000000000.actualclick; email=private@example.com'}));
 const first=conversionEvent(session,'user_one',context,now),retry=conversionEvent(session,'user_one',context,now+1000);
 assert.ok(first);assert.equal(first.event_id,retry?.event_id);assert.equal(first.custom_data.value,99);assert.equal(first.event_source_url,'https://www.slabsupply.co/checkout');
 assert.equal(JSON.stringify(first).includes(session.id),false);assert.equal(JSON.stringify(first).includes('private@example.com'),false);assert.equal(conversionEvent(session,'user_one',{client_user_agent:'Browser'},now),null);
 assert.equal(matchingContext(new Headers({'cookie':'_fbp=not-valid','user-agent':'Browser'})).fbp,undefined);
});

test('Meta registration requires the same verified first-membership flag as reporting and retains deduplication',async()=>{
 const {registrationEvent}=await import('../lib/meta/server');
 const context={client_user_agent:'QA Browser',fbp:'fb.1.1700000000000.valid'};
 const first=registrationEvent(session,'user_one',context,true,now);
 assert.ok(first);assert.equal(first.event_name,'CompleteRegistration');assert.equal(first.event_id,conversionEvent(session,'user_one',context,now)!.event_id+'-membership');
 assert.equal(registrationEvent(session,'user_one',context,true,now+1000)?.event_id,first.event_id);
 assert.equal(registrationEvent(session,'user_one',context,false,now),null);
 assert.equal(registrationEvent({...session,payment_status:'unpaid'},'user_one',context,true,now),null);
 assert.equal(registrationEvent({...session,livemode:false},'user_one',context,true,now),null);
 assert.equal(registrationEvent({...session,metadata:{...session.metadata,membership:'',kind:'bag-order-v2'}},'user_one',context,true,now),null);
 assert.equal(registrationEvent(session,'other',context,true,now),null);
 assert.equal(registrationEvent(session,'user_one',{client_user_agent:'QA'},true,now),null);
});
test('unexpanded Meta IDs retain the exact creative/adset fallback while real IDs take priority',()=>{
 const base='https://www.slabsupply.co/membership?utm_source=meta&utm_medium=paid_social&utm_campaign=slab_supply_memberships_2026&utm_content=it-had-to-be-a-charizard&utm_term=120253493965240758';
 assert.equal(landingAttribution(base+'&ad_id={{ad.id}}&adset_id={{adset.id}}','','mobile').ad,'it-had-to-be-a-charizard');
 assert.equal(landingAttribution(base+'&ad_id={{ad.id}}&adset_id={{adset.id}}','','mobile').adset,'120253493965240758');
 assert.equal(landingAttribution(base+'&ad_id=120253493965250758','','mobile').ad,'120253493965250758');
});
