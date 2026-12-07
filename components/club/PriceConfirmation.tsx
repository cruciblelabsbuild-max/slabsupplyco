'use client';
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {Sparkle,Sparkles} from 'lucide-react';
import GrailBall from '../grails/GrailBall';
import {priceConfirmationFlight} from '../../lib/price-confirmation-flight';
import type {PriceCheckOffer} from '../../lib/price-check-core';
import styles from './PriceConfirmation.module.css';

type RenderedPrice={memberCents:number;savingsCents:number;member:HTMLSpanElement;savings:HTMLSpanElement};
type Confirmation={revealed:{member:boolean;savings:boolean}|null;approve:(offer:PriceCheckOffer)=>void;rendered:(price:RenderedPrice|null)=>void;source:(node:HTMLSpanElement|null)=>void};
const Context=createContext<Confirmation|null>(null);
export const usePriceConfirmation=()=>useContext(Context);

/** Local to one product: a fresh approval and a committed price render must both arrive. */
export default function PriceConfirmation({slug,className,children}:{slug:string;className?:string;children:ReactNode}){
 const [revealed,setRevealed]=useState<{member:boolean;savings:boolean}|null>(null);
 const root=useRef<HTMLDivElement>(null),overlay=useRef<HTMLDivElement>(null),source=useRef<HTMLSpanElement|null>(null),rendered=useRef<RenderedPrice|null>(null),pending=useRef<PriceCheckOffer|null>(null),frame=useRef(0),stop=useRef<(reveal?:boolean)=>void>(()=>{});
 const schedule=useCallback(()=>{
  cancelAnimationFrame(frame.current);
  frame.current=requestAnimationFrame(()=>{
   const offer=pending.current,price=rendered.current,origin=source.current,container=root.current,layer=overlay.current;
   if(!price){stop.current();pending.current=null;setRevealed(null);return;}
   if(!offer)return;
   if(offer.slug!==slug||!origin||!container||!layer||price.memberCents!==offer.finalCents||price.savingsCents!==offer.retailCents-offer.finalCents){pending.current=null;stop.current();setRevealed(null);return;}
   pending.current=null; // Consume before starting: hydration and rerenders cannot replay it.
   stop.current(false);
   if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setRevealed(null);return;}
   const bounds=container.getBoundingClientRect(),relative=(el:Element)=>{const r=el.getBoundingClientRect();return {x:r.left-bounds.left,y:r.top-bounds.top,w:r.width,h:r.height};};
   const range=document.createRange();range.selectNodeContents(origin);const line=range.getClientRects()[0];
   if(!line){setRevealed(null);return;}
   const size=window.matchMedia('(max-width:530px)').matches?24:28;
   const start={x:line.left-bounds.left-size/2-2,y:line.top-bounds.top+line.height/2};
   const targets=[price.member,price.savings],initial=targets.map(relative),originLayout=relative(origin),animations:Animation[]=[];
   let monitor=0,canceled=false,completed=0;
   const cancel=(reveal=true)=>{if(canceled)return;canceled=true;if(reveal)setRevealed(null);cancelAnimationFrame(monitor);animations.forEach(a=>a.cancel());window.removeEventListener('resize',onLayoutChange);motion.removeEventListener('change',onLayoutChange);};
   const onLayoutChange=()=>cancel();
   const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
   stop.current=cancel;
   window.addEventListener('resize',onLayoutChange,{once:true});motion.addEventListener('change',onLayoutChange,{once:true});
   const animate=(el:Element,frames:Keyframe[],options:KeyframeAnimationOptions)=>{const a=el.animate(frames,options);animations.push(a);return a;};
   const flights=Array.from(layer.querySelectorAll<HTMLElement>('[data-flight]'));
   const landings=Array.from(layer.querySelectorAll<HTMLElement>('[data-landing]'));
   // Both animations are created in this same frame and share an explicit timeline start.
   const timeline=document.timeline.currentTime;
   try{targets.forEach((_,i)=>{
    const r=initial[i],target={x:r.x+r.w/2,y:r.y+r.h/2},flight=flights[i],landing=landings[i];
    const path=priceConfirmationFlight({...start,x:start.x+(i===0?-4:4)},target,i===0?24:47);
    landing.style.left=`${target.x}px`;landing.style.top=`${target.y}px`;landing.style.setProperty('--half-width',`${r.w/2}px`);landing.style.setProperty('--half-height',`${r.h/2}px`);
    flight.dataset.duration=String(path.duration);flight.dataset.started=String(timeline);flight.dataset.arrived='';
    const a=animate(flight,path.keyframes,{duration:path.duration,easing:'linear',fill:'forwards'});a.startTime=timeline;
    void a.finished.then(()=>{
     if(canceled)return;
     flight.dataset.arrived=String(document.timeline.currentTime);
     setRevealed(current=>current?{...current,[i===0?'member':'savings']:true}:null);
     const ball=flight.firstElementChild!;
     animate(ball,[{transform:'scale(1)',opacity:1},{transform:'scale(.45)',opacity:0}],{duration:310,easing:'ease-out',fill:'forwards'});
     animate(ball.querySelector(`.${styles.ballTop}`)!,[{transform:'translateY(0)'},{transform:'translateY(-3px)'}],{duration:310,fill:'forwards'});
     animate(ball.querySelector(`.${styles.ballBottom}`)!,[{transform:'translateY(0)'},{transform:'translateY(2px)'}],{duration:310,fill:'forwards'});
     for(const seal of ball.querySelectorAll(`.${styles.ballBand},.${styles.ballButton}`))animate(seal,[{opacity:1},{opacity:0}],{duration:160,fill:'forwards'});
     animate(landing.querySelector('[data-halo]')!,[{opacity:0,transform:'scale(.65)'},{opacity:.45,transform:'scale(1.05)',offset:.25},{opacity:0,transform:'scale(1.4)'}],{duration:400,easing:'ease-out'});
     const glints=landing.querySelectorAll('[data-glint]');
     glints.forEach((glint,j)=>{const drift=[[4,-5],[-4,-3],[4,4]][j];animate(glint,[{opacity:0,transform:'translate(0,0) scale(.65)'},{opacity:1,transform:'translate(0,0) scale(1)',offset:.2},{opacity:0,transform:`translate(${drift[0]}px,${drift[1]}px) scale(.8)`}],{duration:420,easing:'ease-out'});});
     const last=animations[animations.length-1];void last.finished.then(()=>{if(++completed===2)cancel();}).catch(()=>{});
    }).catch(()=>{});
   });}catch{cancel();return;}
   const changed=(a:{x:number;y:number;w:number;h:number},b:typeof a)=>Object.keys(a).some(k=>Math.abs(a[k as keyof typeof a]-b[k as keyof typeof b])>.5);
   const watch=()=>{
    if(canceled)return;
    const nextBounds=container.getBoundingClientRect();
    if(Math.abs(nextBounds.width-bounds.width)>.5||Math.abs(nextBounds.height-bounds.height)>.5||changed(relative(origin),originLayout)||targets.some((target,i)=>changed(relative(target),initial[i]))){cancel();return;}
    monitor=requestAnimationFrame(watch);
   };monitor=requestAnimationFrame(watch);
  });
 },[slug]);
 const approve=useCallback((offer:PriceCheckOffer)=>{pending.current=offer;setRevealed({member:false,savings:false});schedule();},[schedule]);
 const acknowledge=useCallback((price:RenderedPrice|null)=>{rendered.current=price;schedule();},[schedule]);
 const attachSource=useCallback((node:HTMLSpanElement|null)=>{source.current=node;},[]);
 useEffect(()=>()=>{pending.current=null;cancelAnimationFrame(frame.current);stop.current(false);},[slug]);
 return <Context.Provider value={{revealed,approve,rendered:acknowledge,source:attachSource}}><div ref={root} className={`${className||''} ${styles.details}`}>{children}<div ref={overlay} className={styles.overlay} aria-hidden="true">{[0,1].map(i=><div key={i}><div data-flight={i} className={styles.flight}><GrailBall classes={styles}/></div><div data-landing={i} className={styles.landing}><i data-halo className={styles.halo}/><Sparkles data-glint className={styles.sparkles} size={17} strokeWidth={1.5}/><Sparkle data-glint className={styles.glintTop} size={8}/><Sparkle data-glint className={styles.glintBottom} size={6}/></div></div>)}</div></div></Context.Provider>;
}
