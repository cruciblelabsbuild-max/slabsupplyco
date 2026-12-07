export type FlightPoint={x:number;y:number};
export type PriceConfirmationKeyframe={offset:number;transform:string;opacity:number};

/** Pixel coordinates refer to ball centers in the containing overlay. */
export function priceConfirmationFlight(start:FlightPoint,target:FlightPoint,apexOffset:number):{keyframes:PriceConfirmationKeyframe[];duration:number}{
 if(![start.x,start.y,target.x,target.y,apexOffset].every(Number.isFinite)||apexOffset<0)throw new RangeError('Invalid flight geometry');
 const apexY=target.y-apexOffset;
 if(start.y<apexY)throw new RangeError('Flight origin must be below the apex');
 const travelX=target.x-start.x,rise=Math.sqrt(start.y-apexY),fall=Math.sqrt(target.y-apexY);
 const duration=Math.round((540+travelX*4.3)*.88*.7);
 if(duration<=0)throw new RangeError('Invalid flight duration');
 const keyframes=Array.from({length:51},(_,index)=>{
  const t=index/50,x=start.x+travelX*t,y=apexY+(rise-(rise+fall)*t)**2;
  return {offset:t,transform:`translate3d(${x}px, ${y}px, 0) rotate(${-16+48*t}deg)`,opacity:Math.min(1,t/.06)};
 });
 return {keyframes,duration};
}
