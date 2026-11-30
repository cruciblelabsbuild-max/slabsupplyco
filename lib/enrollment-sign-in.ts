import {hasRecentEnrollmentConsent} from "./enrollment-consent";
import {cardQuery} from "./card-intent";
// Route enrollment transfers through the dedicated sign-in page, preserving checkout intent.
export function enrollmentSignInUrl(next?: string,card?: string) {
  return `/sign-in?checkout=continue${next === "trades" ? "&next=trades" : ""}${cardQuery(card)}`;
}
export function existingAccountError(errors: readonly unknown[] | null | undefined) {
  return Boolean(errors?.some(error => error && typeof error === "object" && "code" in error &&
    (error.code === "form_identifier_exists" || error.code === "identifier_already_signed_up")));
}

// OAuth reloads the document. Preserve the inline step and every checkout parameter.
export function enrollmentIdentityUrl(href:string,identity:"sign-in"|"sign-up") {
 const url=new URL(href);
 url.searchParams.set("identity",identity);
 return url.pathname+url.search+url.hash;
}
export function enrollmentAuthResume(identity:string|undefined,hash:string,consent:unknown,now=Date.now()) {
 const accepted=hasRecentEnrollmentConsent(consent,now);
 // Finish an in-progress provider callback even if consent has expired. Payment
 // still requires current consent; authentication itself never grants membership.
 const callback=/^#\/sso-callback(?:[/?]|$)/.test(hash);
 return {showIdentity:Boolean(identity&&accepted)||callback,accepted};
}
