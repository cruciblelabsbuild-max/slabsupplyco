import {annualMembership,membershipPromotionActive} from "../lib/membership-plan";
import styles from "./membership-price.module.css";
export default function MembershipPrice({large=false,prominent=false}:{large?:boolean;prominent?:boolean}){
 if(large)return <>{membershipPromotionActive()&&<s className={styles.was}>{annualMembership.regularDisplay}</s>}<sup>$</sup><strong>{annualMembership.amount}</strong></>;
 return <b className={`${styles.price} ${prominent?styles.prominent:""}`}>{membershipPromotionActive()&&<s aria-label="Regular price">{annualMembership.regularDisplay}</s>}<b>{annualMembership.display}</b></b>;
}
