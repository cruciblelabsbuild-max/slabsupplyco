import {draftCollectorNote,collectorNoteSchema,collectorCopyVersion} from './collector-writing';
import {sameSet} from './inventory-match';
import {randomUUID,createHash} from 'node:crypto';
import type {LaunchCard} from './launch-inventory';
import {catalogSnapshot,ensureCatalog,addCatalogStock} from './inventory-catalog';
import {inventoryDb} from './inventory-db';
import {inferredFields,normalized,type ImportFields} from './inventory-import-input';
import {sourceCards,sourcePhoto,type SourcedCard} from './inventory-sourcing';
import {readPricingRecords} from './card-pricing-store';
import {calculateCardPrice} from './card-pricing';
export type ImportProposal={existingSlug?:string;card?:LaunchCard;photoSource?:string;quantity:number;retailCents?:number;discountBps:number;matchedSource?:SourcedCard;copyVersion?:string;choices?:ImportRow['choices']};
export type ImportRow={id:string;position:number;raw:ImportFields;proposal:ImportProposal|null;status:string;message:string;published_slug:string|null;choices?:{id:string;name:string;set:string;grade?:string;language:string;image:string}[]};
const uuid=(v:string)=>/^[a-f0-9-]{36}$/.test(v);
export async function getImport(id:string){if(!uuid(id))throw Error('Invalid import.');await ensureCatalog();const db=inventoryDb();const batch=(await db`SELECT id,filename,created_at FROM ssc_inventory_imports WHERE id=${id}::uuid`)[0];if(!batch)throw Error('Import not found.');return {...batch,rows:await db`SELECT id,position,raw,proposal,status,message,published_slug FROM ssc_inventory_import_rows WHERE batch_id=${id}::uuid ORDER BY position` as ImportRow[]};}
export async function recentImports(){await ensureCatalog();return inventoryDb()`SELECT b.id,b.filename,b.created_at::text,count(r.id)::int AS rows,count(r.id) FILTER(WHERE r.status='published')::int AS published FROM ssc_inventory_imports b LEFT JOIN ssc_inventory_import_rows r ON r.batch_id=b.id GROUP BY b.id ORDER BY b.created_at DESC LIMIT 12`;}
export async function createImport(id:string,filename:string,fields:ImportFields[],actorId:string,bytes:Uint8Array){
 if(!uuid(id))throw Error('Invalid upload request.');await ensureCatalog();const db=inventoryDb(),hash=createHash('sha256').update(bytes).digest('hex');
 await db.transaction([db`SELECT pg_advisory_xact_lock(hashtextextended(${'import:'+id},0))`,db`INSERT INTO ssc_inventory_imports(id,actor_id,filename,file_hash) VALUES(${id}::uuid,${actorId},${filename.slice(0,180)},${hash}) ON CONFLICT DO NOTHING`,...fields.map((raw,index)=>db`INSERT INTO ssc_inventory_import_rows(id,batch_id,position,raw) SELECT ${randomUUID()}::uuid,${id}::uuid,${index+1},${JSON.stringify(raw)}::jsonb FROM ssc_inventory_imports WHERE id=${id}::uuid AND actor_id=${actorId} AND file_hash=${hash} ON CONFLICT(batch_id,position) DO NOTHING`)]);
 const batch=(await db`SELECT actor_id,file_hash FROM ssc_inventory_imports WHERE id=${id}::uuid`)[0];if(batch.actor_id!==actorId||batch.file_hash!==hash)throw Error('This upload request belongs to a different file. Start a new import.');return getImport(id);
}
function distance(a:string,b:string){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next;}return row[b.length];}
const cardNumber=(n:string)=>(n.match(/#\s*([^\s·]+)/)?.[1]||'').split('/')[0].replace(/[–—]/g,'-').split('-').map(n=>n.replace(/^0+(?=\d)/,'')).join('-').toLowerCase();
export function existingCardMatches(raw:ImportFields,cards:LaunchCard[]){
 const f=inferredFields(raw),base=normalized(f.name.split('#')[0].split(' · ')[0]);
 return cards.filter(c=>{
  if(f.grader&&c.grader!==f.grader||f.grade&&normalized(c.grade)!==normalized(f.grade)||f.language&&normalized(c.language)!==normalized(f.language)||f.year&&c.year!==f.year)return false;
  const variant=`${raw.name} ${raw.variant}`;if(/1st edition|first edition/i.test(variant)&&!/1st edition|first edition/i.test(c.name)||/unlimited/i.test(variant)&&/1st edition|first edition/i.test(c.name)||/reverse holo/i.test(variant)&&!/reverse holo/i.test(c.name)||/(?:non[- ]?holo|regular)/i.test(variant)&&/holo/i.test(c.name))return false;
  if(f.number&&cardNumber(c.name)!==f.number.split('/')[0].replace(/[–—]/g,'-').split('-').map(n=>n.replace(/^0+(?=\d)/,'')).join('-').toLowerCase())return false;
  if(f.set&&!sameSet(f.set,c.set))return false;
  const title=normalized(c.name.split('#')[0].split(' · ')[0]);
  const first=normalized(f.name.split(/\s/)[0]),cardFirst=normalized(c.name.split(/\s/)[0]);
  return base===title||c.physicalCount>1&&/starter|sequential/i.test(raw.name)||base.length>3&&(title.includes(base)||base.includes(title)||distance(base,title)<=Math.max(1,Math.floor(title.length/10)))||first.length>4&&distance(first,cardFirst)<=1;
 });
}
export async function resolveImportRow(batchId:string,rowId:string,edits?:(Partial<ImportFields>&{description?:string}),choice?:string){
 const db=inventoryDb(),batch=await getImport(batchId),row=batch.rows.find(r=>r.id===rowId);if(!row)throw Error('Import row not found.');
 const receipt=(await db`SELECT product_slug FROM ssc_catalog_additions WHERE request_id=${rowId}::uuid`)[0];if(receipt){await db`UPDATE ssc_inventory_import_rows SET status='published',published_slug=${receipt.product_slug} WHERE id=${rowId}::uuid`;return getImport(batchId);}
 if(row.status==='publishing')throw Error('This card is being published. Refresh in a moment.');
 const raw={...row.raw};if(edits)for(const key of Object.keys(raw) as (keyof ImportFields)[])if(typeof edits[key]==='string')raw[key]=edits[key]!.slice(0,500);
 let proposal:ImportProposal|null=null,status='review',message='',choices:ImportRow['choices']=[];
 try{
  const f=inferredFields(raw);if(!f.grade)throw Error('Add a grading company and grade, such as PSA 10 or CGC Pristine 10.');
  const {products}=await catalogSnapshot();let matches=existingCardMatches(raw,products);
  if(choice?.startsWith('existing:')){const selected=products.find(c=>c.slug===choice.slice(9));if(!selected)throw Error('This existing listing is unavailable.');matches=[selected];}
  if(matches.length===1&&(choice?.startsWith('existing:')||f.number||f.set)){
   const c=matches[0],saved=(await readPricingRecords()).find(p=>p.slug===c.slug);if(!saved)throw Error('Existing pricing could not be verified.');
   proposal={existingSlug:c.slug,card:c,quantity:f.quantity,retailCents:saved.retailCents,discountBps:saved.discountBps};
   // Missing variant/language details are shown for an explicit match choice.
   const variant=`${raw.name} ${raw.variant}`;const missingVariant=/1st edition/i.test(c.name)&&!/1st edition|first edition/i.test(variant)||/reverse holo/i.test(c.name)&&!/reverse holo/i.test(variant)||/full art/i.test(c.name)&&!/full art/i.test(variant);
   if(!choice&&(missingVariant||!f.language)){
    choices=[{id:'existing:'+c.slug,name:c.name,set:c.set,grade:c.grade,language:c.language,image:c.image}];message='Confirm the inferred language and variant below.';
   }else{status='ready';message='Existing listing matched. Saved storefront pricing will be retained.';}
  }else if(matches.length>0&&!choice){choices=matches.map(c=>({id:'existing:'+c.slug,name:c.name,set:c.set,grade:c.grade,language:c.language,image:c.image}));message='More than one listing fits. Choose the exact card below.';}
  else{
   const previous=row.proposal?.matchedSource;
   const unchanged=previous&&(['name','set','year','language'] as const).every(key=>raw[key]===row.raw[key]);
   const selected=choice?.startsWith('source:')?choice.slice(7):unchanged?previous.sourceId:undefined;
   const found=await sourceCards(f,selected);
   if(!found.length)throw Error('No verified photo match was found. Refine the card name, number, set or language and search again.');
   if((found.length>1||found[0].requiresConfirmation)&&!selected){choices=found.map(c=>({id:'source:'+c.sourceId,...c}));message='Choose the exact card and artwork below.'+(found.some(c=>c.yearProvided)?' Promo sets span multiple years; confirm the card number and year.':'');}
   else{
    const source=found[0] as SourcedCard;
    if(f.retail===null){proposal={matchedSource:source,quantity:f.quantity,discountBps:f.discountBps};message='Artwork matched. Add a retail price to prepare this listing.';}else{
    const price=calculateCardPrice(f.retail*100,f.discountBps),variant=raw.variant||raw.name.match(/1st edition(?: holo)?|reverse holo|full art|\bholo\b/i)?.[0]||'';
    const card:LaunchCard={slug:`inventory-${rowId}`,name:source.name+(variant?` · ${variant.replace(/\b\w/g,c=>c.toUpperCase())}`:''),set:source.set,year:source.year,language:source.language,grader:f.grader,grade:f.grade,gradeNumber:f.gradeNumber,quantity:f.quantity,physicalCount:1,category:'Member selection',image:`/cards/uploads/${rowId}.webp`,retail:price.retail,member:price.member,description:'',collectorNote:''};
    let copyError='';
    try{
     const edited=typeof edits?.description==='string'?collectorNoteSchema.parse(edits.description):undefined;
     const saved=row.proposal?.copyVersion===collectorCopyVersion&&row.proposal.card&&unchanged&&row.proposal.card.grade===card.grade?row.proposal.card:undefined;
     const copy=edited?{description:edited,collectorNote:edited.split('. ')[0]+'.'}:saved?{description:saved.description,collectorNote:saved.collectorNote}:await draftCollectorNote(card,source);
     card.description=copy.description;card.collectorNote=copy.collectorNote;
    }catch(error){copyError=error instanceof Error?error.message:'Add a collector’s note below.';}
    proposal={card,copyVersion:card.description?collectorCopyVersion:undefined,matchedSource:source,photoSource:source.image,quantity:f.quantity,retailCents:f.retail*100,discountBps:f.discountBps};
    status=card.description?'ready':'review';message=copyError||`New listing prepared${source.yearProvided?'; year supplied in your spreadsheet':''}${f.language?'':'; language inferred as '+source.language}.`;
    }
   }
  }
 }catch(error){message=error instanceof Error?error.message:'This card could not be matched. Please refine the details.';}
 // Match choices stay inside the stored proposal envelope; they are never catalog stock.
 const stored={...proposal,choices};
 await db`UPDATE ssc_inventory_import_rows SET raw=${JSON.stringify(raw)}::jsonb,proposal=${JSON.stringify(stored)}::jsonb,status=${status},message=${message},updated_at=now() WHERE id=${rowId}::uuid AND batch_id=${batchId}::uuid AND status NOT IN ('published','publishing')`;
 return getImport(batchId);
}
export async function publishImportRow(batchId:string,rowId:string,actorId:string){
 await ensureCatalog();const db=inventoryDb();if(!uuid(rowId)||!uuid(batchId))throw Error('Invalid import row.');
 const receipt=(await db`SELECT product_slug FROM ssc_catalog_additions WHERE request_id=${rowId}::uuid AND EXISTS(SELECT 1 FROM ssc_inventory_import_rows WHERE id=${rowId}::uuid AND batch_id=${batchId}::uuid)`)[0];
 if(receipt){await db`UPDATE ssc_inventory_import_rows SET status='published',published_slug=${receipt.product_slug} WHERE id=${rowId}::uuid`;return getImport(batchId);}
 const row=(await db`UPDATE ssc_inventory_import_rows SET status='publishing',updated_at=now() WHERE id=${rowId}::uuid AND batch_id=${batchId}::uuid AND status IN ('ready','publishing') RETURNING proposal`)[0];if(!row)throw Error('Resolve this row before publishing.');
 const proposal=row.proposal as ImportProposal;
 try{
  if(!proposal.card||!proposal.quantity||typeof proposal.retailCents!=='number')throw Error('The listing is incomplete.');
  const image=!proposal.existingSlug&&proposal.photoSource?{id:rowId,content:await sourcePhoto(proposal.photoSource),sourceUrl:proposal.photoSource}:undefined;
  if(!proposal.existingSlug&&!image)throw Error('A verified high-resolution image is required.');
  if(!proposal.existingSlug&&(proposal.copyVersion!==collectorCopyVersion||!collectorNoteSchema.safeParse(proposal.card.description).success))throw Error('Prepare and review the collector’s note before publishing.');
  const card=proposal.existingSlug?undefined:proposal.card;
  const result=await addCatalogStock({requestId:rowId,actorId,existingSlug:proposal.existingSlug,card,quantity:proposal.quantity,retailCents:proposal.retailCents,discountBps:proposal.discountBps,image});
  await db`UPDATE ssc_inventory_import_rows SET status='published',published_slug=${result.slug},message=${`${result.quantity} ${result.quantity===1?'copy':'copies'} added to member deals.`},updated_at=now() WHERE id=${rowId}::uuid`;
 }catch(error){await db`UPDATE ssc_inventory_import_rows SET status='ready',message=${error instanceof Error?error.message:'Publication could not finish. Retry safely.'},updated_at=now() WHERE id=${rowId}::uuid AND NOT EXISTS(SELECT 1 FROM ssc_catalog_additions WHERE request_id=${rowId}::uuid)`;throw error;}
 return getImport(batchId);
}
