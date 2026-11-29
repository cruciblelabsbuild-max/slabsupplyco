import test from 'node:test';import assert from 'node:assert/strict';
import {draftCollectorNote,collectorNoteSchema,pikachu088Note} from '../lib/collector-writing';
const card={name:'Pikachu #027',set:'SVP Black Star Promos',year:'2023',language:'English',grade:'PSA 10'},source={sourceId:'en:svp-027',image:'https://images.pokemontcg.io/svp/27_hires.png'};
test('the revised uploaded Pikachu note describes its actual artwork instead of repeating listing metadata',async()=>{
 const result=await draftCollectorNote({...card,name:'Pikachu #088'},{...source,sourceId:'en:svp-088'});assert.equal(result.description,pikachu088Note);assert.match(result.description,/Sprigatito/);assert.match(result.description,/Pawmi/);assert.doesNotMatch(result.description,/condition designation|PSA|member pricing|2023/);assert.equal(collectorNoteSchema.safeParse(result.description).success,true);
});
test('missing writing credentials leave a reviewable draft instead of generic filler',async()=>{
 const saved=process.env.OPENAI_API_KEY;delete process.env.OPENAI_API_KEY;
 try{await assert.rejects(()=>draftCollectorNote(card,source),/Connect the writing service/);}finally{if(saved!==undefined)process.env.OPENAI_API_KEY=saved;}
});
test('automatic drafting sends approved artwork, preserves the complete note, and does not store the response at the provider',async()=>{
 const original=globalThis.fetch,key=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='sk-test-fixture';
 const note='A little scene is doing the work here. Pikachu pauses among the flowers, giving this familiar character a quieter moment than its usual battle pose. We chose it for the pleasure of following those small details around the illustration and coming back to a picture that still feels welcoming.';
 globalThis.fetch=async(url,options)=>{assert.equal(url,'https://api.openai.com/v1/responses');const body=JSON.parse(String(options?.body));assert.equal(body.store,false);assert.equal(body.input[0].content[1].image_url,source.image);return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({description:note,collectorNote:'A little scene is doing the work here.'})}]}]});};
 try{assert.equal((await draftCollectorNote(card,source)).description,note);}finally{globalThis.fetch=original;if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;}
});
