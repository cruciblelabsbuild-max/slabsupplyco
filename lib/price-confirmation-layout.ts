export type PriceConfirmationRect={left:number;top:number;width:number;height:number};
export type PriceConfirmationLayout={width:number;height:number;origin:PriceConfirmationRect;targets:PriceConfirmationRect[]};
/** Measure in the product's local coordinates so ordinary page scrolling is inert. */
export function priceConfirmationLayout(root:PriceConfirmationRect,origin:PriceConfirmationRect,targets:PriceConfirmationRect[]):PriceConfirmationLayout{
 const local=(rect:PriceConfirmationRect):PriceConfirmationRect=>({left:rect.left-root.left,top:rect.top-root.top,width:rect.width,height:rect.height});
 return {width:root.width,height:root.height,origin:local(origin),targets:targets.map(local)};
}
/** A half-pixel tolerance ignores subpixel measurement noise, not real reflow. */
export function priceConfirmationLayoutChanged(before:PriceConfirmationLayout,after:PriceConfirmationLayout):boolean{
 const differs=(a:number,b:number)=>!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>.5;
 const rectChanged=(a:PriceConfirmationRect,b:PriceConfirmationRect)=>(['left','top','width','height'] as const).some(key=>differs(a[key],b[key]));
 return differs(before.width,after.width)||differs(before.height,after.height)||before.targets.length!==after.targets.length||rectChanged(before.origin,after.origin)||before.targets.some((target,index)=>rectChanged(target,after.targets[index]));
}
