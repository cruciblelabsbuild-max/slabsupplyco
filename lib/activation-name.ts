import {verifiedMembershipItem} from './membership-subscription-core';
import type Stripe from 'stripe';
import {cleanMemberName} from './member-name';
import {checkoutStatus} from './checkout-status';

/** Billing details are trusted only after payment and membership ownership are verified. */
export function paidActivationName(session:Stripe.Checkout.Session,userId:string):string|null {
 const subscription=session.subscription;
 if(session.client_reference_id!==userId||session.metadata?.clerk_user_id!==userId||!subscription||typeof subscription!=='object'||subscription.metadata.clerk_user_id!==userId||!verifiedMembershipItem(subscription)||!checkoutStatus(session).paid)return null;
 return cleanMemberName(session.customer_details?.name)?.split(' ')[0]||null;
}
