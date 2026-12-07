'use client';
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {Sparkle,Sparkles} from 'lucide-react';
import GrailBall from '../grails/GrailBall';
import {priceConfirmationFlight} from '../../lib/price-confirmation-flight';
import {PriceConfirmationGate} from '../../lib/price-confirmation-gate';
import {priceConfirmationLayout,priceConfirmationLayoutChanged} from '../../lib/price-confirmation-layout';
import type {PriceCheckOffer} from '../../lib/price-check-core';
import styles from './PriceConfirmation.module.css';

type RenderedPrice={memberCents:number;savingsCents:number;member:HTMLSpanElement;savings:HTMLSpanElement};
type Confirmation={diagnostic:string;revealed:{member:boolean;savings:boolean}|null;approve:(offer:PriceCheckOffer)=>void;rendered:(price:RenderedPrice|null)=>void;source:(node:HTMLSpanElement|null)=>void};
const Context=createContext<Confirmation|null>(null);
export const usePriceConfirmation=()=>useContext(Context);

/** Local to one product: a fresh approval and a committed price render must both arrive. */
export default function PriceConfirmation({slug,className,children}:{slug:string;className?:string;children:ReactNode}){
 const [revealed,setRevealed]=useState<{member:boolean;savings:boolean}|null>(null),[diagnostic,setDiagnostic]=useState('Waiting for a price check.');
 const root=useRef<HTMLDivElement>(null),overlay=useRef<HTMLDivElement>(null),source=useRef<HTMLSpanElement|null>(null),rendered=useRef<RenderedPrice|null>(null),gate=useRef(new PriceConfirmationGate(slug)),timeout=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),frame=useRef(0),stop=useRef<(reveal?:boolean)=>void>(()=>{});
 const schedule=useCallback(()=>{
  cancelAnimationFrame(frame.current);
  frame.current=requestAnimationFrame(()=>{
   const price=rendered.current,origin=source.current,container=root.current,layer=overlay.current;
   // React may commit the refreshed offer, hold release and result text separately.
   // Missing prerequisites mean wait, not discard the one fresh approval.
   if(!price){
    if(gate.current.pending){setDiagnostic('Waiting for the price render.');return;}
    stop.current();setRevealed(null);return;
   }
   if(!origin||!container||!layer)return;
   const offer=gate.current.consume();
   if(!offer){if(gate.current.pending)setDiagnostic('Waiting for matching prices and confirmation text.');return;}
   clearTimeout(timeout.current);timeout.current=undefined;
   stop.current(false);
   if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setDiagnostic('Reduce Motion is enabled on this device.');setRevealed(null);return;}
   const bounds=container.getBoundingClientRect();
   const range=document.createRange();range.selectNodeContents(origin);const line=range.getClientRects()[0];
   if(!line){setDiagnostic('The text origin could not be measured.');setRevealed(null);return;}
   const size=window.matchMedia('(max-width:530px)').matches?24:28;
   const start={x:line.left-bounds.left-size/2-2,y:line.top-bounds.top+line.height/2};
   const targets=[price.member,price.savings],measure=()=>priceConfirmationLayout(container.getBoundingClientRect(),origin.getBoundingClientRect(),targets.map(el=>el.getBoundingClientRect())),initial=measure(),animations:Animation[]=[];
   let monitor=0,canceled=false,completed=0;
   const cancel=(reveal=true,reason='Both balls landed.')=>{if(canceled)return;canceled=true;if(reveal){setRevealed(null);setDiagnostic(reason);}cancelAnimationFrame(monitor);animations.forEach(a=>a.cancel());if(motion.removeEventListener)motion.removeEventListener('change',onMotionChange);else motion.removeListener(onMotionChange);};
   const onMotionChange=()=>cancel(true,'The motion preference changed during flight.');
   const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
   stop.current=cancel;
   if(motion.addEventListener)motion.addEventListener('change',onMotionChange,{once:true});else motion.addListener(onMotionChange);
   const animate=(el:Element,frames:Keyframe[],options:KeyframeAnimationOptions)=>{const a=el.animate(frames,options);animations.push(a);return a;};
   const flights=Array.from(layer.querySelectorAll<HTMLElement>('[data-flight]'));
   const landings=Array.from(layer.querySelectorAll<HTMLElement>('[data-landing]'));
   // Both animations are created in this same frame and share an explicit timeline start.
   const timeline=document.timeline.currentTime;
   setDiagnostic('Both balls started.');
   try{targets.forEach((_,i)=>{
    const r=initial.targets[i],target={x:r.left+r.width/2,y:r.top+r.height/2},flight=flights[i],landing=landings[i];
    const path=priceConfirmationFlight({...start,x:start.x+(i===0?-4:4)},target,i===0?24:47);
    landing.style.left=`${target.x}px`;landing.style.top=`${target.y}px`;landing.style.setProperty('--half-width',`${r.width/2}px`);landing.style.setProperty('--half-height',`${r.height/2}px`);
    flight.dataset.duration=String(path.duration);flight.dataset.started=String(timeline);flight.dataset.arrived='';
    const a=animate(flight,path.keyframes,{duration:path.duration,easing:'linear',fill:'forwards'});a.startTime=timeline;
    void a.finished.then(()=>{
     if(canceled)return;
     flight.dataset.arrived=String(document.timeline.currentTime);
     setDiagnostic(i===0?'Member price ball landed; waiting for savings.':'Both balls landed.');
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
   });}catch(error){cancel(true,`Browser animation error: ${error instanceof Error?error.name+' — '+error.message:'unknown'}`);return;}
   const watch=()=>{
    if(canceled)return;
    // Safari's toolbar and ordinary scroll move viewport rectangles without reflow.
    // Only cancel when the actual geometry inside this product changes.
    if(priceConfirmationLayoutChanged(initial,measure())){cancel(true,'Product layout changed during flight.');return;}
    monitor=requestAnimationFrame(watch);
   };monitor=requestAnimationFrame(watch);
  });
 },[slug]);
 const approve=useCallback((offer:PriceCheckOffer)=>{
  gate.current.approve(offer);gate.current.commit(rendered.current);gate.current.origin(Boolean(source.current));clearTimeout(timeout.current);
  setDiagnostic('Offer approved; waiting for prices.');setRevealed({member:false,savings:false});
  // Safety fallback only; committed refs, never a timer, trigger the animation.
  timeout.current=setTimeout(()=>{if(gate.current.pending){gate.current.clear();setRevealed(null);setDiagnostic('Timed out waiting for the product render.');}},10000);
  schedule();
 },[schedule]);
 const acknowledge=useCallback((price:RenderedPrice|null)=>{rendered.current=price;gate.current.commit(price);schedule();},[schedule]);
 const attachSource=useCallback((node:HTMLSpanElement|null)=>{source.current=node;gate.current.origin(Boolean(node));schedule();},[schedule]);
 useEffect(()=>()=>{gate.current.clear();clearTimeout(timeout.current);cancelAnimationFrame(frame.current);stop.current(false);},[slug]);
 return <Context.Provider value={{diagnostic,revealed,approve,rendered:acknowledge,source:attachSource}}><div ref={root} className={`${className||''} ${styles.details}`}>{children}<div ref={overlay} className={styles.overlay} aria-hidden="true">{[0,1].map(i=><div key={i}><div data-flight={i} className={styles.flight}><GrailBall classes={styles}/></div><div data-landing={i} className={styles.landing}><i data-halo className={styles.halo}/><Sparkles data-glint className={styles.sparkles} size={17} strokeWidth={1.5}/><Sparkle data-glint className={styles.glintTop} size={8}/><Sparkle data-glint className={styles.glintBottom} size={6}/></div></div>)}</div></div></Context.Provider>;
}
