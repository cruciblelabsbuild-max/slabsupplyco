"use client";
import {membershipPlanQuery,type MembershipPlan} from '../../lib/membership-plan';
import {enrollmentOfferQuery} from "../../lib/enrollment-campaign";
import { useSignUp } from "@clerk/nextjs";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { enrollmentSignInUrl, existingAccountError } from "../../lib/enrollment-sign-in";

// Observe Clerk's enrollment errors without looking up or exposing account emails ourselves.
export default function ExistingAccountRedirect({ next,card,bagCheckout=false,offerCode,plan }: { next?: "trades";card?:string;bagCheckout?:boolean;offerCode?:string;plan?:MembershipPlan }) {
  const { errors } = useSignUp();
  const router = useRouter();
  const exists = existingAccountError(errors.raw) || existingAccountError(Object.values(errors.fields));
  useEffect(() => {
    if (exists) router.replace(bagCheckout?"/checkout?bag=1&identity=sign-in"+enrollmentOfferQuery(offerCode)+membershipPlanQuery(plan):enrollmentSignInUrl(next,card,offerCode,plan));
  }, [exists, next, card, bagCheckout,offerCode,plan, router]);
  return null;
}
