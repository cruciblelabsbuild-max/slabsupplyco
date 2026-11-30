"use client";
import {useEffect,useRef,type ReactNode} from 'react';

/** Promise-only, one-time reveal. The full letter remains visible without JavaScript. */
export default function PromiseLetterReveal({children,className}:{children:ReactNode;className:string}){
 const ref=useRef<HTMLElement>(null);
 useEffect(()=>{
  const paper=ref.current;
  if(!paper||!('IntersectionObserver' in window)||!paper.animate)return;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  if(motion.matches)return;
  const animations:Animation[]=[];
  const finish=()=>animations.forEach(animation=>animation.finish());
  const observer=new IntersectionObserver(entries=>{
   if(!entries.some(entry=>entry.isIntersecting))return;
   observer.disconnect();
   if(motion.matches)return;
   animations.push(paper.animate([
    {clipPath:'inset(0 0 94% 0 round 12px)'},
    {clipPath:'inset(0 0 0% 0 round 12px)'}
   ],{duration:1000,easing:'cubic-bezier(.16,1,.3,1)'}));
   for(const child of Array.from(paper.children))animations.push(child.animate([{opacity:.15},{opacity:1}],{duration:650,delay:120,easing:'ease-out',fill:'backwards'}));
  },{threshold:0,rootMargin:'0px 0px -80px 0px'});
  observer.observe(paper);
  paper.addEventListener('focusin',finish);
  motion.addEventListener('change',finish);
  return()=>{observer.disconnect();animations.forEach(animation=>animation.cancel());paper.removeEventListener('focusin',finish);motion.removeEventListener('change',finish);};
 },[]);
 return <article ref={ref} className={className} aria-labelledby="founder-letter-title">{children}</article>;
}
