import {inventoryDb} from './inventory-db';
import {confirmedGrailDrop,ensureGrails,type GrailDrop} from './grail-data';
import {grailCycle} from './grail-cycle';
import {nextMonthlyGrailRelease} from './grail-release';
import {grailFeatures} from './grail-selection';
export async function discoveryDrop(now=new Date()):Promise<GrailDrop|null>{
 const cycle=grailCycle(now),release=nextMonthlyGrailRelease(now);
 const current=await confirmedGrailDrop(cycle.current);
 if(current&&!current.preview_only&&current.month===cycle.current&&(!current.ends_at||Date.parse(current.ends_at)>now.getTime())&&current.cards.some(c=>c.stock==='available'||c.stock==='reserved'))return current;
 const upcoming=await confirmedGrailDrop(release.month);
 if(upcoming&&!upcoming.preview_only&&(!upcoming.ends_at||Date.parse(upcoming.ends_at)>now.getTime()))return upcoming;
 const cards=grailFeatures(release.month);
 return cards.length?{month:release.month,starts_at:release.startsAt,ends_at:null,preview_only:true,cards}:null;
}
let ready:Promise<void>|undefined;
export function ensureGrailReveals(){return ready||=(async()=>{await ensureGrails();const db=inventoryDb();await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended('ssc-grail-reveal-schema',0))`,db`CREATE TABLE IF NOT EXISTS ssc_grail_reveals(user_id text NOT NULL,drop_month text NOT NULL,card_slug text NOT NULL,seen_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(user_id,drop_month,card_slug))`]);})().catch(e=>{ready=undefined;throw e;});}
export async function revealedGrails(userId:string,month:string){await ensureGrailReveals();return (await inventoryDb()`SELECT card_slug FROM ssc_grail_reveals WHERE user_id=${userId} AND drop_month=${month}`).map(r=>String(r.card_slug));}
export async function recordGrailReveal(userId:string,month:string,slug:string,now=new Date()){
 const drop=await discoveryDrop(now);
 if(!drop||drop.month!==month||!drop.cards.some(c=>c.slug===slug))throw Error('This grail release has changed. Refresh the page.');
 await ensureGrailReveals();await inventoryDb()`INSERT INTO ssc_grail_reveals(user_id,drop_month,card_slug) VALUES(${userId},${month},${slug}) ON CONFLICT DO NOTHING`;
}
