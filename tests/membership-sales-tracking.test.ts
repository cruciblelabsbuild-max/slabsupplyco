import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {emptyJourneyMetrics,membershipProgress,membershipSalesAdId,resolveMetaAdId,journeySummary,journeyMatches} from '../lib/analytics-journey-core';
import {landingAttribution} from '../lib/attribution';
import {measurementQaTarget} from '../lib/measurement-qa-target';
import {firstMembershipUpdateSql} from '../lib/meta/server';
import {journeyRowsReport} from '../lib/visitor-journeys';
test('Sales ad resolves direct IDs or exact tag pairs, with a distinct older Traffic ad',()=>{
 const a={source:'meta',medium:'paid_social',campaign:'slab_supply_memberships_2026',ad:'it-had-to-be-a-charizard'};
 assert.equal(resolveMetaAdId(a),membershipSalesAdId);
 for(const patch of [{source:'direct'},{medium:'social'},{campaign:'slab_supply_launch_2026'},{ad:'it-had-to-be-a-charizard-evergreen-square'}])assert.equal(resolveMetaAdId({...a,...patch}),'');
 const u='https://www.slabsupply.co/membership?utm_source=meta&utm_medium=paid_social&utm_campaign=slab_supply_memberships_2026&utm_content=it-had-to-be-a-charizard&ad_id={{ad.id}}';
 assert.equal(resolveMetaAdId(landingAttribution(u,'','mobile')),membershipSalesAdId);
 assert.equal(resolveMetaAdId({...a,ad:'120253413093640758'}),'120253413093640758');
});
test('Sales funnel uses the filtered cohort, shows landing once and includes required sign-in',()=>{
 const steps=['landings','details','entryClicks','signupViews','clicks','authRequired','authCompleted','checkouts','memberships'] as const;
 const m=emptyJourneyMetrics();for(const key of steps)m[key]=1;m.visits=1;
 const full={metrics:m,landing:'/membership'},stopped={metrics:{...emptyJourneyMetrics(),visits:1,landings:1,details:1},landing:'/membership'};
 const result=membershipProgress([full,stopped],true);
 assert.deepEqual(result.map(x=>x.label),['Membership landing','Become a member clicked','Signup started','Sign-in completed, when required','Membership Stripe checkout','First paid membership']);
 assert.deepEqual(result.map(x=>x.count),[2,1,1,1,1,1]);assert.equal(result[1].progressPercent,50);
 assert.equal(membershipProgress([stopped],true).some(x=>x.key==='authCompleted'),false);
 const rows=journeyRowsReport([{id:'sales',source:'meta',medium:'paid_social',campaign:'slab_supply_memberships_2026',ad:'it-had-to-be-a-charizard',landing:'/membership',landed:true,details:true,entry_clicked:true,clicked:true,auth_required:true,auth_completed:true,membership_checkout:true,membership_paid:true,pages:['/membership','/join']},{id:'qa',qa_run_id:'qa-run',source:'meta',medium:'paid_social',ad:membershipSalesAdId,landing:'/membership',landed:true,pages:['/membership']}]);
 for(const traffic of ['meta','qa'] as const){const filter={traffic,ad:membershipSalesAdId},summary=journeySummary(rows.segments,filter),selected=rows.recent.filter(r=>journeyMatches(r,filter));assert.equal(summary.total.visits,selected.length);assert.equal(summary.total.visits,1);assert.equal(summary.sources[0].ad,membershipSalesAdId);}
});
test('QA destination is explicitly allowlisted and preserves ad tags and macro fallbacks',()=>{
 const params=new URLSearchParams({destination:'/membership',utm_source:'meta',utm_medium:'paid_social',utm_campaign:'slab_supply_memberships_2026',utm_content:'it-had-to-be-a-charizard',ad_id:'{{ad.id}}',adset_id:'120253493965240758',token:'private'});
 const target=measurementQaTarget('https://www.slabsupply.co',params);assert.equal(target.pathname,'/membership');assert.equal(target.searchParams.has('token'),false);assert.equal(target.searchParams.get('ad_id'),'{{ad.id}}');assert.equal(resolveMetaAdId(landingAttribution(target.href,'','mobile')),membershipSalesAdId);
 for(const destination of ['//outside.test','https://outside.test','/trade-admin','/membership?bad=1'])assert.throws(()=>measurementQaTarget('https://www.slabsupply.co',new URLSearchParams({destination})));
 assert.equal(measurementQaTarget('https://www.slabsupply.co',new URLSearchParams()).pathname,'/');
});
test('persisted first-payment flag excludes repeat paid memberships and card-only purchases',async()=>{
 const db=new PGlite();try{await db.exec(`CREATE TABLE ssc_checkouts(session_id text,user_id text,status text,payload jsonb,created_at timestamptz);CREATE TABLE ssc_marketing_checkouts(session_id text,user_id text,includes_membership boolean,first_membership boolean DEFAULT false,paid_at timestamptz,created_at timestamptz);`);
 await db.exec(`INSERT INTO ssc_marketing_checkouts VALUES('first','new',true,false,NULL,'2026-12-07'),('repeat','returning',true,false,NULL,'2026-12-07'),('cards','new',false,false,NULL,'2026-12-07');
 INSERT INTO ssc_checkouts VALUES
 ('prior','returning','paid','{"metadata":{"membership":"founding-annual","membership_cents":"14900","membership_discount_cents":"5000"}}','2026-12-01'),
 ('first','new','paid','{"metadata":{"membership":"annual","membership_plan":"annual","membership_cents":"14900","membership_discount_cents":"5000"}}','2026-12-07'),
 ('repeat','returning','paid','{"metadata":{"membership":"monthly","membership_plan":"monthly","membership_cents":"1999","membership_discount_cents":"400"}}','2026-12-07'),
 ('cards','new','paid','{"metadata":{"kind":"bag-order-v2","membership_cents":"0","card_cents":"4000"}}','2026-12-07');`);
 assert.equal((await db.query<{first_membership:boolean}>(firstMembershipUpdateSql,['first'])).rows[0].first_membership,true);
 assert.equal((await db.query<{first_membership:boolean}>(firstMembershipUpdateSql,['repeat'])).rows[0].first_membership,false);
 assert.equal((await db.query<{first_membership:boolean}>(firstMembershipUpdateSql,['cards'])).rows[0].first_membership,false);
 }finally{await db.close();}
});
