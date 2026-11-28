import {annualMembership,membershipPromotionActive} from "../lib/membership-plan";
import styles from "./membership-price.module.css";
export default function MembershipPrice({large=false,prominent=false}:{large?:boolean;prominent?:boolean}){
 if(large)return <b className={styles.large}>{membershipPromotionActive()&&<s className={styles.was}>{annualMembership.regularDisplay}</s>}<strong>{annualMembership.display}</strong></b>;
 return <b className={`${styles.price} ${prominent?styles.prominent:""}`}>{membershipPromotionActive()&&<s aria-label="Regular price">{annualMembership.regularDisplay}</s>}<b>{annualMembership.display}</b></b>;
}
