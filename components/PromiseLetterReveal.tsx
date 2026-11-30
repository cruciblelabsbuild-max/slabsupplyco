"use client";
import {useEffect,useRef,type ReactNode} from 'react';

/** Promise-only, one-time reveal. The full letter remains visible without JavaScript. */
export default function PromiseLetterReveal({children,className}:{children:ReactNode;className:string}){
 const ref=useRef<HTMLElement>(null);
 useEffect(()=>{
  const paper=ref.current;
  if(!paper)return;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  // Restored reading positions should never have their text hidden again.
  if(motion.matches||paper.getBoundingClientRect().top<0)return;
  let frame=0,progress=0,complete=false;
  const finish=()=>{
   complete=true;
   window.cancelAnimationFrame(frame);
   paper.style.removeProperty('clip-path');
   window.removeEventListener('scroll',schedule);
   window.removeEventListener('resize',schedule);
  };
  function update(){
   frame=0;
   if(complete)return;
   const top=paper!.getBoundingClientRect().top,height=paper!.offsetHeight;
   // Let the opening edge travel through the viewport as the reader scrolls,
   // rather than finishing on a timer while the letter is still below the fold.
   const revealed=window.innerHeight*.12+(window.innerHeight*.9-top)*.85;
   progress=Math.max(progress,Math.min(1,Math.max(0,revealed/height)));
   if(progress>=1){finish();return;}
   paper!.style.clipPath=`inset(0 0 ${(1-progress)*100}% 0 round 12px)`;
  }
  function schedule(){if(!frame&&!complete)frame=window.requestAnimationFrame(update);}
  update();
  if(!complete){window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);}
  paper.addEventListener('focusin',finish);
  motion.addEventListener('change',finish);
  return()=>{finish();paper.removeEventListener('focusin',finish);motion.removeEventListener('change',finish);};
 },[]);
 return <article ref={ref} className={className} aria-labelledby="founder-letter-title">{children}</article>;
}
