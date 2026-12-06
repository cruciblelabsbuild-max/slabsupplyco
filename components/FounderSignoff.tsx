import Image from 'next/image';
import styles from './FounderSignoff.module.css';

export default function FounderSignoff(){
 return <div className={styles.signoff}>
  <div className={styles.portraits} role="img" aria-label="Slab Supply Co. founders Jonathan and Alexander">
   {[styles.first,styles.second].map(position=><span className={`${styles.portrait} ${position}`} key={position}><Image src="/founders/jonathan-and-alexander.png" width={1774} height={887} alt="" sizes="134px"/></span>)}
  </div>
  <div className={styles.copy}><span className={styles.names}>Jonathan &amp; Alexander</span><span className={styles.role}>Founders, Slab Supply Co.</span></div>
 </div>;
}
