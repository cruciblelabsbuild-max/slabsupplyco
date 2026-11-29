import {listingImageryFaq} from "../../../lib/listing-faq";
import { annualMembership } from "../../../lib/membership-plan";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import InquiryForm from "../../../components/club/InquiryForm";
export const metadata = { title: "A little help · Slab Supply Co." };
const questions = () => [
  [listingImageryFaq.q, listingImageryFaq.a],
  ["How do I become a member?", "Choose Become a member, create your account or sign in, and complete secure payment through Stripe. Your membership begins when payment is confirmed."],
  ["Are member deals available to purchase?", "Available cards can be added to your bag and purchased at member pricing. Adding cards to a bag or starting checkout does not reserve them. Availability is confirmed when payment completes."],
  [`How does the ${annualMembership.display} annual membership work?`, `${annualMembership.renewalCopy} Cards are purchased separately. Membership includes member pricing, trade-in opportunities, monthly grail drops, and member benefits; it does not reserve a specific card.`],
  ["How do I manage renewal?", "Open Profile → Membership to update payment details, view invoices, check your renewal date, or cancel renewal through Stripe’s secure billing portal. For help, email members@slabsupply.co."],
  ["Does submitting a trade-in commit me to anything?", "No. Interest is not a quote or an agreement to sell. Review and accept a written offer before shipping anything."],
  ["Where are shipping and return policies?", "Our Terms of service cover card orders, shipping, damaged or incorrect deliveries, and trade-in returns. Your checkout and order confirmation show the shipping details for your purchase. Contact orders@slabsupply.co for order support or trades@slabsupply.co for trade-in questions."],
];
export default function HelpPage() {
  return <><section className="club-page-intro section-shell"><p className="eyebrow">A little help, from the membership</p><h1>Good questions.<br /><em>Straight answers.</em></h1><p>Membership, member deals, or a card on your mind. Start here—or send us a note.</p></section><section className="section-shell club-help-layout club-section-bottom"><div><div className="club-help-links"><Link href="/account">Manage membership <ArrowRight size={17} /></Link><Link href="/trade-ins">Talk trade-ins <ArrowRight size={17} /></Link><Link href="/membership/terms">Renewal & cancellation <ArrowRight size={17} /></Link></div><div className="club-faq">{questions().map(([q, a]) => <details key={q}><summary>{q}<span aria-hidden="true">+</span></summary><p style={{whiteSpace:"pre-line"}}>{a}</p></details>)}</div></div><div className="club-panel"><p className="eyebrow">Collector to collector</p><h2>What’s on your mind?</h2><p>Tell us what you need. Please keep payment details and sensitive information out of your note.</p>{Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_D1_DATABASE_ID && process.env.CLOUDFLARE_D1_API_TOKEN) && <InquiryForm kind="note" />}</div></section></>;
}
