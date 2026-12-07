import {test} from 'node:test';
import assert from 'node:assert/strict';
import {priceConfirmationFlight,type PriceConfirmationKeyframe} from '../lib/price-confirmation-flight';
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
function position(frame:PriceConfirmationKeyframe){const values=frame.transform.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)!;return {x:Number(values[1]),y:Number(values[2]),rotation:Number(values[4])};}

test('both throws land exactly at the amount center, with 51 uniformly spaced ballistic frames',()=>{
 const start={x:15,y:290},target={x:155,y:115};
 for(const apexOffset of [24,47]){
  const flight=priceConfirmationFlight(start,target,apexOffset);
  assert.equal(flight.keyframes.length,51);
  const first=position(flight.keyframes[0]),last=position(flight.keyframes[50]);
  near(first.x,start.x);near(first.y,start.y);near(last.x,target.x);near(last.y,target.y);
  const apexY=target.y-apexOffset,rise=Math.sqrt(start.y-apexY),fall=Math.sqrt(target.y-apexY);
  flight.keyframes.forEach((frame,index)=>{
   const t=index/50,p=position(frame);assert.equal(frame.offset,t);
   near(p.x,start.x+(target.x-start.x)*t);
   near(p.y,apexY+(rise-(rise+fall)*t)**2);
   near(p.rotation,-16+48*t);
  });
  // Constant vertical acceleration: every second finite difference is equal.
  const ys=flight.keyframes.map(frame=>position(frame).y),acceleration=ys[2]-2*ys[1]+ys[0];
  for(let i=2;i<ys.length;i++)near(ys[i]-2*ys[i-1]+ys[i-2],acceleration);
 }
});

test('preview horizontal distances produce the shorter member flight and longer savings flight',()=>{
 const start={x:20,y:300};
 const member=priceConfirmationFlight(start,{x:159,y:100},24),savings=priceConfirmationFlight(start,{x:272,y:100},47);
 assert.equal(member.duration,1001);assert.equal(savings.duration,1429);assert.ok(member.duration<savings.duration);
 assert.equal(member.keyframes[0].opacity,0);near(member.keyframes[1].opacity,1/3);near(member.keyframes[2].opacity,2/3);
 assert.equal(member.keyframes[3].opacity,1);assert.equal(member.keyframes[50].opacity,1);
});

test('translation does not change the trajectory or duration, and invalid layouts fail before animation',()=>{
 const a=priceConfirmationFlight({x:10,y:200},{x:150,y:100},24),b=priceConfirmationFlight({x:60,y:220},{x:200,y:120},24);
 assert.equal(a.duration,b.duration);
 a.keyframes.forEach((frame,index)=>{const p=position(frame),q=position(b.keyframes[index]);near(q.x-p.x,50);near(q.y-p.y,20);});
 assert.throws(()=>priceConfirmationFlight({x:0,y:0},{x:100,y:100},24),RangeError);
 assert.throws(()=>priceConfirmationFlight({x:NaN,y:200},{x:100,y:100},24),RangeError);
 assert.throws(()=>priceConfirmationFlight({x:0,y:200},{x:100,y:100},-1),RangeError);
});
