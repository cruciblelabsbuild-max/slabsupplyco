'use client';
import MembershipBenefitBoxes,{type MembershipExamples} from './MembershipBenefitBoxes';
import styles from './membership-value.module.css';
export default function MembershipValueCalculator({examples}:{examples:MembershipExamples}){
 return <section className={`membership-value-section ${styles.section}`} id='membership-value' aria-labelledby='membership-value-title'><div className='section-shell'><div className='value-heading'><p className='eyebrow'>The membership math</p><h2 id='membership-value-title'>See how the<br/><em>savings add up.</em></h2></div><MembershipBenefitBoxes examples={examples} homepage/></div></section>;
}
