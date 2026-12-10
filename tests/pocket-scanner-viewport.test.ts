import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scannerViewportGeometry,type ScannerViewportInput} from '../lib/pocket-scanner-viewport';
const base:ScannerViewportInput={mobile:true,frame:{top:0,bottom:844,height:844},viewport:{offsetTop:0,height:844},safeArea:0,controls:[],prioritizeChat:false};
const geometry=(patch:Partial<ScannerViewportInput>={})=>scannerViewportGeometry({...base,...patch});
function contained(input:ScannerViewportInput){
 const result=scannerViewportGeometry(input),frameBottom=input.frame.top+input.frame.height;
 const panelBottom=frameBottom-result.bottom,panelTop=panelBottom-result.maxHeight;
 assert.ok(panelBottom<=result.visibleBottom+1e-8);
 assert.ok(panelTop>=result.visibleTop-1e-8);
 assert.ok(result.maxHeight>=0);assert.ok(result.reserve>=0);
 return result;
}
test('keyboard pan is positioned against the real fixed frame even if innerHeight would shrink',()=>{
 const result=contained({...base,viewport:{offsetTop:230,height:400},prioritizeChat:true});
 assert.deepEqual(result,{bottom:226,maxHeight:376,reserve:0,visibleTop:230,visibleBottom:630});
 // No innerHeight input exists: its conflicting 400px value cannot leave the chat below the keyboard.
});
test('a fixed frame that already shrank or moved is not compensated twice',()=>{
 assert.deepEqual(geometry({frame:{top:0,bottom:400,height:400},viewport:{offsetTop:230,height:400},prioritizeChat:true}),{bottom:12,maxHeight:376,reserve:0,visibleTop:0,visibleBottom:400});
 assert.deepEqual(geometry({frame:{top:230,bottom:630,height:400},viewport:{offsetTop:230,height:400},prioritizeChat:true}),{bottom:12,maxHeight:376,reserve:0,visibleTop:230,visibleBottom:630});
});
test('stale keyboard offsets are clamped when the full viewport returns',()=>{
 assert.deepEqual(geometry({viewport:{offsetTop:230,height:844}}),{bottom:12,maxHeight:820,reserve:0,visibleTop:0,visibleBottom:844});
 assert.deepEqual(geometry({viewport:{offsetTop:-100,height:900}}),geometry());
});
test('normal mobile placement avoids the actual bottom CTA or home indicator without double counting',()=>{
 const result=contained({...base,safeArea:34,controls:[{top:779,bottom:844}]});
 assert.equal(result.reserve,65);assert.equal(result.bottom,77);assert.equal(result.maxHeight,755);
 assert.equal(geometry({safeArea:34}).bottom,46);
});
test('composer priority ignores competing bars and a safe-area inset already behind the keyboard',()=>{
 const result=contained({...base,viewport:{offsetTop:230,height:400},safeArea:34,controls:[{top:565,bottom:630}],prioritizeChat:true});
 assert.equal(result.bottom,226);assert.equal(result.reserve,0);assert.equal(result.maxHeight,376);
});
test('floating, hidden-under-keyboard and oversized controls cannot push the panel offscreen',()=>{
 assert.equal(geometry({viewport:{offsetTop:230,height:400},controls:[{top:320,bottom:385},{top:779,bottom:844}]}).reserve,0);
 const result=contained({...base,controls:[{top:-500,bottom:844}]});
 assert.equal(result.maxHeight,168);assert.equal(result.reserve,652);
});
test('short landscape viewports use their actual remaining height without a forced minimum',()=>{
 const input={...base,frame:{top:0,bottom:390,height:390},viewport:{offsetTop:170,height:100},controls:[{top:205,bottom:270}]};
 const result=contained(input);assert.equal(result.maxHeight,76);assert.equal(result.reserve,0);assert.equal(result.bottom,132);
 const tiny=contained({...base,frame:{top:0,bottom:16,height:16},viewport:{offsetTop:0,height:16}});assert.equal(tiny.maxHeight,0);assert.equal(tiny.bottom,8);
});
test('desktop retains its 19px edge and ignores mobile controls; no VisualViewport falls back to the fixed frame',()=>{
 assert.deepEqual(geometry({mobile:false,safeArea:34,controls:[{top:779,bottom:844}]}),{bottom:19,maxHeight:806,reserve:0,visibleTop:0,visibleBottom:844});
 assert.deepEqual(geometry({viewport:undefined}),geometry());
});
test('invalid metrics remain finite and bounded rather than creating negative heights or infinite CSS offsets',()=>{
 for(const patch of [
  {viewport:{offsetTop:NaN,height:Infinity},safeArea:Infinity},
  {viewport:{offsetTop:Infinity,height:-100},controls:[{top:NaN,bottom:Infinity}]},
  {frame:{top:NaN,bottom:844,height:NaN},viewport:{offsetTop:0,height:NaN}},
  {frame:{top:0,bottom:NaN,height:-1},viewport:{offsetTop:200,height:400},safeArea:34},
 ]){
  const result=geometry(patch);assert.ok(Object.values(result).every(Number.isFinite));assert.ok(result.maxHeight>=0&&result.reserve>=0&&result.bottom>=0);assert.ok(result.visibleBottom>=result.visibleTop);
 }
});
