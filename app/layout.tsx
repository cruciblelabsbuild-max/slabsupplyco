import {catalogSnapshot} from "../lib/inventory-catalog";
import {memberSelection} from "../lib/member-selection";
import {pricingSnapshot} from "../lib/card-pricing-store";
import {defaultCardPrices} from "../lib/card-pricing";
import {membershipForUser} from "../lib/member-subscription";
import { getMember } from "../lib/member-session";
import MetaTracking from "../components/MetaTracking";
import MembershipJourneyTracking from "../components/MembershipJourneyTracking";
import UsageTracking from "../components/UsageTracking";
import ArrivalHandoff from "../components/club/ArrivalHandoff";
import BagProvider from "../components/club/BagProvider";
import IdentityProvider from "../components/club/IdentityProvider";
import { authConfigured } from "../lib/auth-config";
import type { Metadata } from "next";
import "./globals.css";
import "./member-refinements.css";

export const metadata: Metadata = {
  title: "Slab Supply Co. — Graded cards, better economics",
  description: "Early access for an independent graded-card membership built around below-retail member pricing and transparent trade-in credit.",
  metadataBase: new URL("https://slabsupplyco.vercel.app"),
  openGraph: {
    title: "Slab Supply Co. — A better way to collect.",
    description: "Join early access for a new graded-card membership.",
    type: "website",
  },
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const selection=await catalogSnapshot().then(c=>c.units).catch(()=>memberSelection);
  const prices=await pricingSnapshot().catch(()=>defaultCardPrices());
  const member = await getMember();
  const activeMembership=!!member&&(await membershipForUser(member.id)).state==="active-test";
  return <html lang="en" data-scroll-behavior="smooth"><head><link rel="preload" href="/fonts/manrope-400.ttf" as="font" type="font/ttf" crossOrigin="anonymous"/><link rel="preload" href="/fonts/manrope-700.ttf" as="font" type="font/ttf" crossOrigin="anonymous"/><link rel="preload" href="/fonts/fraunces-600.ttf" as="font" type="font/ttf" crossOrigin="anonymous"/></head><body data-member={activeMembership ? "true" : undefined}><IdentityProvider enabled={authConfigured()} initialName={member?.name ?? null} activeMembership={activeMembership}><BagProvider initialUserId={member?.id??null} initialPrices={prices} initialSelection={selection}><UsageTracking/><MembershipJourneyTracking/><MetaTracking/><ArrivalHandoff>{children}</ArrivalHandoff></BagProvider></IdentityProvider></body></html>;
}