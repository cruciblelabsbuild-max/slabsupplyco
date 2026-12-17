"use client";
import {useId} from 'react';
import type {MembershipPlan} from '../lib/membership-plan';
import styles from './billing-plan-selector.module.css';
export default function BillingPlanSelector({value,onChange,disabled=false}:{value:MembershipPlan;onChange:(plan:MembershipPlan)=>void;disabled?:boolean}){
 const id=useId();
 return <fieldset className={styles.selector} disabled={disabled}><legend>Billing plan</legend>{(['annual','monthly'] as const).map(plan=><label key={plan}><input type="radio" name={`billing-plan-${id}`} value={plan} checked={value===plan} onChange={()=>onChange(plan)}/><span>{plan==='annual'?'Annual':'Monthly'}</span></label>)}</fieldset>;
}
