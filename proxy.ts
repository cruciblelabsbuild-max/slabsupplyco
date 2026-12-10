import { clerkMiddleware } from "@clerk/nextjs/server";

import { NextResponse, NextRequest, type NextFetchEvent } from "next/server";
import { authConfigured } from "./lib/auth-config";
import { isPublicGuestRequest, publicGuestHeader } from "./lib/public-guest";
const clerk = clerkMiddleware();
export default function proxy(request: NextRequest, event: NextFetchEvent) {
  const headers = new Headers(request.headers);
  // Never trust a client-supplied hint about whether authentication ran.
  headers.delete(publicGuestHeader);
  // Contact notes validate origin, consent and rate limits without requiring Clerk.
  // Other endpoints authenticate with provider signatures, same-origin cookies, or worker tokens.
  if (["/api/pocket-scanner/chat", "/api/notes", "/api/inventory", "/api/cards/price-check", "/api/stripe/webhook", "/api/shippo/webhook", "/api/bag", "/api/internal/shipping", "/api/internal/email", "/api/internal/billing", "/api/internal/live-billing", "/api/email/webhook", "/api/email/unsubscribe", "/api/email/card-image"].includes(request.nextUrl.pathname)) return NextResponse.next({request:{headers}});
  if (isPublicGuestRequest(request)) {
    headers.set(publicGuestHeader, "1");
    return NextResponse.next({request:{headers}});
  }
  const sanitized = new NextRequest(request, {headers});
  return authConfigured() ? clerk(sanitized, event) : NextResponse.next({request:{headers}});
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
