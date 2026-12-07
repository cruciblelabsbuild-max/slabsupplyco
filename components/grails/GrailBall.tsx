import {Sparkles} from 'lucide-react';
type BallClasses=Readonly<Record<string,string>>;
/** Shared coral-and-cream ball used by the grail reveal and price confirmation. */
export default function GrailBall({classes}:{classes:BallClasses}){
 return <div className={classes.ball} aria-hidden="true"><div className={classes.ballTop}/><div className={classes.ballBottom}/><div className={classes.ballBand}/><div className={classes.ballButton}><Sparkles size={25} strokeWidth={1.2}/></div></div>;
}
