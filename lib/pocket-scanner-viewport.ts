export type ScannerViewportFrame={top:number;bottom:number;height:number};
export type ScannerViewportInput={
 mobile:boolean;
 frame:ScannerViewportFrame;
 viewport?:{offsetTop:number;height:number};
 safeArea:number;
 controls:ReadonlyArray<{top:number;bottom:number}>;
 prioritizeChat:boolean;
};
const finite=(value:number,fallback=0)=>Number.isFinite(value)?value:fallback;
const clamp=(value:number,minimum:number,maximum:number)=>Math.min(maximum,Math.max(minimum,value));
/** Use the measured fixed containing block, not innerHeight, which may change independently on iOS. */
export function scannerViewportGeometry({mobile,frame,viewport,safeArea,controls,prioritizeChat}:ScannerViewportInput){
 const frameTop=finite(frame.top),reportedHeight=finite(frame.height),range=finite(frame.bottom,frameTop)-frameTop;
 const frameHeight=Math.max(0,reportedHeight>0?reportedHeight:range),frameBottom=frameTop+frameHeight;
 const requestedHeight=viewport?finite(viewport.height,frameHeight):frameHeight;
 const visibleHeight=clamp(requestedHeight>0?requestedHeight:frameHeight,0,frameHeight);
 // A full-height viewport cannot retain a stale keyboard-pan offset. Clamp it back inside the fixed frame.
 const visibleTop=clamp(viewport?finite(viewport.offsetTop,frameTop):frameTop,frameTop,frameBottom-visibleHeight);
 const visibleBottom=visibleTop+visibleHeight,gutter=Math.min(mobile?12:19,visibleHeight/2);
 const available=Math.max(0,visibleHeight-gutter*2);
 let reserve=0;
 if(mobile&&!prioritizeChat){
  const safe=Math.max(0,finite(safeArea)),dockingTolerance=Math.max(2,Math.min(safe,40)+2);
  reserve=safe;
  for(const control of controls){
   if(!Number.isFinite(control.top)||!Number.isFinite(control.bottom)||control.bottom<=control.top)continue;
   // Ignore off-screen/floating bars: reserving all space below one can move the chat above the screen.
   if(control.top<visibleBottom&&control.bottom>visibleTop&&Math.abs(control.bottom-visibleBottom)<=dockingTolerance){
    reserve=Math.max(reserve,visibleBottom-Math.max(visibleTop,control.top));
   }
  }
  // In constrained space, keep the header/composer and a little conversation visible before avoiding another control.
  reserve=clamp(reserve,0,Math.max(0,available-Math.min(168,available)));
 }
 return {bottom:Math.max(0,frameBottom-visibleBottom)+gutter+reserve,maxHeight:Math.max(0,available-reserve),reserve,visibleTop,visibleBottom};
}
