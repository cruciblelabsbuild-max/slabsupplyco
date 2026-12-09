import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {analyticsSchema} from '../db/analytics/schema';
import {signedInAccountsSql} from '../lib/signed-in-accounts';
import {signedInAccountRows,type SignedInProfile} from '../lib/signed-in-accounts-core';

const range={from:Date.parse('2026-12-01'),to:Date.parse('2026-12-10')};
const profile=(id:string,patch:Partial<SignedInProfile>={}):SignedInProfile=>({id,firstName:'Test',lastName:'Collector',lastSignInAt:Date.parse('2026-12-05T12:00:00Z'),lastActiveAt:null,privateMetadata:{},primaryEmailAddressId:'primary',emailAddresses:[{id:'primary',emailAddress:`${id}@example.com`,verification:{status:'verified'}}],...patch});
const visit=(n:number)=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;

test('Clerk sign-ins show verified identities without inventing a journey or checkout',()=>{
 const rows=signedInAccountRows([profile('one'),profile('unverified',{emailAddresses:[{id:'primary',emailAddress:'unverified@example.com',verification:{status:'unverified'}}]}),profile('old',{lastSignInAt:range.from-1}),profile('boundary',{lastSignInAt:range.to})],[],range);
 assert.equal(rows.length,2);
 const one=rows.find(row=>row.id==='one')!;
 assert.equal(one.name,'Test Collector');assert.equal(one.email,'one@example.com');assert.equal(one.lastSignInAt,'2026-12-05T12:00:00.000Z');assert.equal(one.journeyLinked,false);assert.equal(one.sourceLabel,'Journey not linked');assert.equal(one.stage,'Signed in');assert.equal(one.membershipCheckout,false);assert.equal(one.firstPaidAt,null);
 assert.equal(rows.find(row=>row.id==='unverified')?.email,null);
});

test('unique accounts combine authenticated visits, keep activity distinct from login, and choose a real linked source',()=>{
 const profiles=[profile('one',{lastSignInAt:null}),profile('two')];
 const base={user_id:'one',visit_id:visit(1),visit_exists:true,account_count:1,last_active_at:'2026-12-06',last_sign_in_at:null,source:'meta',medium:'paid_social',campaign:'slab_supply_memberships_2026',ad:'it-had-to-be-a-charizard'};
 const rows=signedInAccountRows(profiles,[base,{...base,visit_id:visit(2),membership_checkout:true,last_active_at:'2026-12-07'}],range),one=rows.find(row=>row.id==='one')!;
 assert.equal(rows.length,2);assert.equal(one.lastSignInAt,null);assert.equal(one.lastActiveAt,'2026-12-07T00:00:00.000Z');assert.equal(one.stage,'Membership Stripe checkout created');assert.equal(one.membershipCheckout,true);assert.equal(one.firstPaidAt,null);assert.equal(one.sourceLabel,'Charizard · Membership Sales');assert.ok(one.sourceDetail.includes('120253493965250758'));
});

test('internal, admin and QA-only accounts are excluded from the directory and linked results',()=>{
 const internal=profile('internal',{emailAddresses:[{id:'primary',emailAddress:'cruciblelabs.build@gmail.com',verification:{status:'verified'}}]}),company=profile('company',{emailAddresses:[{id:'primary',emailAddress:'trades@slabsupply.co',verification:{status:'verified'}}]}),admin=profile('admin',{privateMetadata:{tradeAdmin:true}}),excluded=profile('excluded',{privateMetadata:{analyticsExcluded:true}}),qa=profile('qa'),live=profile('live');
 const activity=[{user_id:'qa',qa_run_id:visit(9),last_active_at:'2026-12-05'},{user_id:'live',qa_run_id:visit(9),first_paid_at:'2026-12-05'},{user_id:'live',qa_run_id:null,last_active_at:'2026-12-06'}];
 const rows=signedInAccountRows([internal,company,admin,excluded,qa,live],activity,range);
 assert.deepEqual(rows.map(row=>row.id),['live']);assert.equal(rows[0].firstPaidAt,null);
});

test('account switches never transfer another account’s page stages or source',()=>{
 const rows=signedInAccountRows([profile('one')],[{user_id:'one',visit_id:visit(1),visit_exists:true,account_count:2,last_active_at:'2026-12-05',source:'meta',medium:'paid_social',ad:'120253493965250758',auth_completed:true,signup_clicked:true,details:true,membership_checkout:true}],range);
 assert.equal(rows[0].stage,'Membership Stripe checkout created');assert.equal(rows[0].sourceLabel,'Journey not linked');assert.equal(rows[0].journeyLinked,false);
});

test('production query keeps signed-in, card checkout, first payment, renewal, QA, and switched accounts separate',async()=>{
 const db=new PGlite();try{
  await db.exec('CREATE TABLE ssc_checkouts(session_id text,user_id text,payload jsonb)');await db.exec(analyticsSchema);await db.exec(analyticsSchema);
  for(let i=1;i<=5;i++)await db.query(`INSERT INTO ssc_visit_sessions(id,source,medium,campaign,ad,landing,device,last_path,created_at,qa_run_id) VALUES($1,'meta','paid_social','slab_supply_memberships_2026','it-had-to-be-a-charizard','/membership','mobile','/join','2026-12-05',$2::uuid)`,[visit(i),i===5?visit(5):null]);
  await db.query(`INSERT INTO ssc_signed_in_visits(session_id,user_id,first_authenticated_at,last_authenticated_at,last_sign_in_at) VALUES($1,'signed','2026-12-05','2026-12-06','2026-12-05'),($2,'switchOne','2026-12-05','2026-12-06','2026-12-05'),($2,'switchTwo','2026-11-01','2026-11-01','2026-11-01'),($3,'qa','2026-12-05','2026-12-06','2026-12-05')`,[visit(1),visit(4),visit(5)]);
  for(const i of [1,2,3,4,5])await db.query(`INSERT INTO ssc_usage_events(session_id,event,path,intent,created_at) VALUES($1,'auth_complete','/join','membership','2026-12-05')`,[visit(i)]);
  await db.query(`INSERT INTO ssc_marketing_checkouts(session_id,user_id,visit_id,checkout_kind,includes_membership,first_membership,created_at,paid_at,qa_run_id) VALUES('card','cards',$1,'bag-order-v2',false,false,'2026-12-05','2026-12-05',NULL),('first','paid',$2,'membership-v2',true,true,'2026-12-05','2026-12-06',NULL),('renewal','renewal',$3,'membership-v2',true,false,'2026-12-05','2026-12-05',NULL),('qa','qa',$4,'membership-v2',true,true,'2026-12-05','2026-12-05',$4::uuid)`,[visit(2),visit(3),null,visit(5)]);
  const activity=(await db.query<Record<string,unknown>>(signedInAccountsSql,['2026-12-01','2026-12-10'])).rows;
  assert.equal(activity.find(row=>row.user_id==='switchOne')?.account_count,2);assert.equal(activity.find(row=>row.user_id==='switchOne')?.auth_completed,false);
  const rows=signedInAccountRows(['signed','cards','paid','renewal','switchOne','qa'].map(id=>profile(id)),activity,range);
  assert.equal(rows.length,5);assert.equal(rows.find(row=>row.id==='signed')?.stage,'Sign-in completed');assert.equal(rows.find(row=>row.id==='cards')?.membershipCheckout,false);assert.equal(rows.find(row=>row.id==='cards')?.firstPaidAt,null);assert.equal(rows.find(row=>row.id==='paid')?.firstPaidAt,'2026-12-06T00:00:00.000Z');assert.equal(rows.find(row=>row.id==='paid')?.stage,'First paid membership recorded');assert.equal(rows.find(row=>row.id==='renewal')?.firstPaidAt,null);assert.equal(rows.find(row=>row.id==='renewal')?.journeyLinked,false);assert.equal(rows.find(row=>row.id==='switchOne')?.sourceLabel,'Journey not linked');assert.equal(rows.some(row=>row.id==='qa'),false);
 }finally{await db.close();}
});
