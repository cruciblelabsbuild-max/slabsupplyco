import {test} from 'node:test';
import assert from 'node:assert/strict';
import {priceConfirmationLayout,priceConfirmationLayoutChanged,type PriceConfirmationRect} from '../lib/price-confirmation-layout';
const root={left:16,top:250,width:358,height:700},origin={left:40,top:800,width:280,height:40},targets=[{left:130,top:620,width:70,height:34},{left:250,top:620,width:60,height:34}];
const move=(rect:PriceConfirmationRect,x:number,y:number)=>({...rect,left:rect.left+x,top:rect.top+y});
test('scroll and whole-block viewport translation preserve local flight geometry',()=>{
 const before=priceConfirmationLayout(root,origin,targets),after=priceConfirmationLayout(move(root,0,-380),move(origin,0,-380),targets.map(rect=>move(rect,0,-380)));
 assert.deepEqual(before,after);assert.equal(priceConfirmationLayoutChanged(before,after),false);
 const horizontal=priceConfirmationLayout(move(root,17,-100),move(origin,17,-100),targets.map(rect=>move(rect,17,-100)));
 assert.equal(priceConfirmationLayoutChanged(before,horizontal),false);
});
test('viewport height alone has no role; real block size, origin and target changes cancel',()=>{
 const before=priceConfirmationLayout(root,origin,targets);
 assert.equal(priceConfirmationLayoutChanged(before,priceConfirmationLayout({...root,width:359},origin,targets)),true);
 assert.equal(priceConfirmationLayoutChanged(before,priceConfirmationLayout({...root,height:701},origin,targets)),true);
 assert.equal(priceConfirmationLayoutChanged(before,priceConfirmationLayout(root,move(origin,0,1),targets)),true);
 assert.equal(priceConfirmationLayoutChanged(before,priceConfirmationLayout(root,origin,[targets[0],move(targets[1],1,0)])),true);
 assert.equal(priceConfirmationLayoutChanged(before,priceConfirmationLayout(root,origin,[{...targets[0],width:71},targets[1]])),true);
 assert.equal(priceConfirmationLayoutChanged(before,priceConfirmationLayout(root,origin,targets.slice(0,1))),true);
});
test('half-pixel noise is tolerated but a larger relative shift cancels',()=>{
 const before=priceConfirmationLayout(root,origin,targets);
 assert.equal(priceConfirmationLayoutChanged(before,priceConfirmationLayout(root,origin,targets.map(rect=>move(rect,.5,-.5)))),false);
 assert.equal(priceConfirmationLayoutChanged(before,priceConfirmationLayout(root,origin,targets.map(rect=>move(rect,.51,0)))),true);
 assert.equal(priceConfirmationLayoutChanged(before,{...before,width:NaN}),true);
});
