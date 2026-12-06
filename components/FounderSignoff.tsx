import Image from 'next/image';
import styles from './FounderSignoff.module.css';

export default function FounderSignoff(){
 return <div className={styles.signoff}>
  <div className={styles.portraits} role="img" aria-label="Slab Supply Co. founders Brandon, Kate and Alexander">
   <span className={`${styles.portrait} ${styles.first}`}><Image src="/founders/brandon-and-alexander.png" width={1774} height={887} alt="" sizes="134px"/></span>
   <span className={`${styles.portrait} ${styles.kate}`}><Image src="/founders/kate.webp" width={512} height={512} alt="" sizes="52px"/></span>
   <span className={`${styles.portrait} ${styles.second}`}><Image src="/founders/brandon-and-alexander.png" width={1774} height={887} alt="" sizes="134px"/></span>
  </div>
  <div className={styles.copy}><span className={styles.names}>Brandon, Kate &amp; Alexander</span><span className={styles.role}>Founders, Slab Supply Co.</span></div>
 </div>;
}
