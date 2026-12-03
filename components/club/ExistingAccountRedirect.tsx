"use client";
import { useSignUp } from "@clerk/nextjs";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { enrollmentSignInUrl, existingAccountError } from "../../lib/enrollment-sign-in";

// Observe Clerk's enrollment errors without looking up or exposing account emails ourselves.
export default function ExistingAccountRedirect({ next,card,bagCheckout=false }: { next?: "trades";card?:string;bagCheckout?:boolean }) {
  const { errors } = useSignUp();
  const router = useRouter();
  const exists = existingAccountError(errors.raw) || existingAccountError(Object.values(errors.fields));
  useEffect(() => {
    if (exists) router.replace(bagCheckout?"/checkout?bag=1&identity=sign-in":enrollmentSignInUrl(next,card));
  }, [exists, next, card, bagCheckout, router]);
  return null;
}
