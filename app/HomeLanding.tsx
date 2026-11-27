"use client";
import { annualMembership } from "../lib/membership-plan";


import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  Check,
  Gem,
  Sparkles,
  X,
} from "lucide-react";
import { FormEvent, useEffect, useRef, useState } from "react";
import Logo from "./Logo";
import Link from "next/link";
import CardPricing from "../components/CardPricing";
import TradeJourney from "../components/TradeJourney";
import MembershipValueCalculator from "../components/MembershipValueCalculator";
import { ClubHeader, MobileAccountBar } from "../components/club/ClubShell";

type SubmitState = "idle" | "submitting" | "success" | "error";

const faqs = [
  {
    label: "Member savings",
    q: "How much can I actually save?",
    a: "Savings vary by card. Each listing shows the reference retail value, member price, and dollar savings. Your member Home tracks savings across completed purchases. The annual membership fee is separate.",
  },
  {
    label: "Market prices",
    q: "How do you determine market prices?",
    a: "We start with recent verified sales across reputable marketplaces, then account for grading company, grade, card and slab condition, sales velocity, and outliers. Unsold asking prices do not establish value.",
  },
  {
    label: "Trade-in value",
    q: "Which cards qualify for 100% trade credit?",
    a: "Select approved slabs qualify for up to 100% of the fair retail value established at review. Eligibility depends on demand, liquidity, grade, slab condition, and inventory needs. We review PSA, CGC, BGS, and select recognized services; raw cards and altered or damaged slabs are not eligible.",
  },
  {
    label: "Trade-in inspection",
    q: "What happens if a trade-in quote changes after inspection?",
    a: "If inspection finds a difference from the submitted details, we explain it and provide a revised quote for your approval. Credit or payment is confirmed after inspection; a revised offer requires your agreement.",
  },
  {
    label: "New arrivals",
    q: "How often are new cards and grail drops available?",
    a: "Grail drops run monthly, with release dates and quantities announced for each drop. Check Member deals for new cards and Grail drops for current releases.",
  },
  {
    label: "Membership & cancellation",
    q: "What does membership cost, and how do cancellations work?",
    a: `Membership is ${annualMembership.display} USD per year and renews annually until canceled. Manage your subscription and cancel renewal from Membership in your Profile. Your cancellation confirmation shows the date your subscription ends. Card purchases are separate.`,
  },
  {
    label: "Card availability",
    q: "What happens if a card I want sells out?",
    a: "Sold-out cards are no longer available to purchase. Check Member deals and Grail drops for the next listings and releases. Membership does not reserve a specific card or guarantee an allocation.",
  },
  {
    label: "Member benefits",
    q: "What other member perks are included?",
    a: "We’ll be adding exclusive member perks from time to time. At launch, every member gets one free general-admission Collect-A-Con ticket per membership year.",
  },
  {
    label: "Independent by design",
    q: "Is Slab Supply affiliated with Pokémon or a grading company?",
    a: "No. Slab Supply Co. is independent and is not affiliated with, endorsed by, or sponsored by Pokémon, Nintendo, The Pokémon Company, Game Freak, Creatures, or any grading company.",
  },
];


const shelfCards = [
  { image: "/cards/snorlax-psa9-normalized.webp", alt: "1999 Jungle Snorlax holo graded PSA 9", kicker: "1999 · Vintage holo · PSA 9", name: "Jungle Snorlax #11", retail: "$700", member: "$595", savings: "$105", interest: "Vintage holos like 1999 Jungle Snorlax" },
  { image: "/cards/lugia-psa8-normalized.webp", alt: "2000 Neo Genesis Lugia holo graded PSA 8", kicker: "2000 · Neo-era holo · PSA 8", name: "Neo Genesis Lugia #9", retail: "$1,550", member: "$1,395", savings: "$155", interest: "Neo-era holos like 2000 Neo Genesis Lugia" },
  { image: "/cards/charizard-151-psa10-normalized.webp", alt: "2023 151 Charizard ex special illustration graded PSA 10", kicker: "2023 · Special illustration · PSA 10", name: "151 Charizard ex #199", retail: "$1,275", member: "$1,084", savings: "$191", interest: "Modern special illustrations like 2023 151 Charizard ex" },
  { image: "/cards/charizard-evolutions-psa9-normalized.webp", alt: "2016 Evolutions Charizard holo graded PSA 9", kicker: "2016 · Classic reissue holo · PSA 9", name: "Evolutions Charizard #11", retail: "$210", member: "$179", savings: "$31", interest: "Classic Charizard holos like 2016 Evolutions" },
  { image: "/cards/umbreon-celebrations-psa10-normalized.webp", alt: "2021 Celebrations Umbreon Gold Star graded PSA 10", kicker: "2021 · Gold Star · PSA 10", name: "Celebrations Umbreon #17", retail: "$285", member: "$242", savings: "$43", interest: "Gold Star cards like Celebrations Umbreon" },
  { image: "/cards/pikachu-grey-felt-psa10-normalized.webp", alt: "2023 Pikachu with Grey Felt Hat promo graded PSA 10", kicker: "2023 · Art promo · PSA 10", name: "Pikachu with Grey Felt Hat", retail: "$2,525", member: "$2,145", savings: "$380", interest: "Art promos like Pikachu with Grey Felt Hat" },
];

function track(event: string, metadata: Record<string, unknown> = {}) {
  const sessionKey = "pc_session";
  let sessionId = sessionStorage.getItem(sessionKey);
  if (!sessionId) {
    sessionId = crypto.randomUUID();
    sessionStorage.setItem(sessionKey, sessionId);
  }
  const body = JSON.stringify({ event, sessionId, path: location.pathname, metadata });
  if (navigator.sendBeacon) {
    navigator.sendBeacon("/api/events", new Blob([body], { type: "application/json" }));
  } else {
    fetch("/api/events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => null);
  }
}

export default function Home() {
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteState, setNoteState] = useState<SubmitState>("idle");
  const [noteMessage, setNoteMessage] = useState("");
  const shelfRef = useRef<HTMLDivElement>(null);
  const [shelfIndex, setShelfIndex] = useState(0);
  const [shelfPageSize, setShelfPageSize] = useState(1);
  const [faqIndex, setFaqIndex] = useState(0);
  const [noteStartedAt, setNoteStartedAt] = useState(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    track("page_view", {
      ref: Boolean(params.get("ref")),
      utm_source: params.get("utm_source"),
      utm_medium: params.get("utm_medium"),
      utm_campaign: params.get("utm_campaign"),
    });
  }, []);

  function moveFaq(direction: -1 | 1) {
    setFaqIndex((current) => (current + direction + faqs.length) % faqs.length);
    track("faq_navigated", { direction: direction > 0 ? "next" : "previous" });
  }

  function chooseFaq(index: number) {
    setFaqIndex(index);
    track("faq_navigated", { position: index + 1 });
  }

  useEffect(() => {
    document.body.style.overflow = noteOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [noteOpen]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 821px)");
    const updatePageSize = () => setShelfPageSize(media.matches ? 3 : 1);
    updatePageSize();
    media.addEventListener("change", updatePageSize);
    return () => media.removeEventListener("change", updatePageSize);
  }, []);

  function openTrade() {
    track("tradein_started");
    window.location.assign("/trade-ins#start-trade");
  }

  function openNote() {
    setNoteStartedAt(Date.now());
    setNoteOpen(true);
    track("note_started");
  }

  async function submitNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNoteState("submitting");
    setNoteMessage("");
    const data = new FormData(event.currentTarget);
    const payload = {
      firstName: data.get("firstName"),
      email: data.get("email"),
      message: data.get("message"),
      company: data.get("company"),
      consent: data.get("consent") === "on",
      startedAt: noteStartedAt,
    };
    try {
      const response = await fetch("/api/notes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message || "We couldn’t send your note. Please try again.");
      setNoteState("success");
      setNoteMessage(result.message || "Your note is on its way.");
      track("note_submitted");
    } catch (error) {
      setNoteState("error");
      setNoteMessage(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    }
  }

  function expressShelfInterest(label: string) {
    track("shelf_interest", { label });
    try { sessionStorage.setItem("ssc_join_preferences",JSON.stringify({interest:"buying",collectingFocus:label,consent:false})); } catch { /* Enrollment remains available. */ }
    window.location.assign("/join");
  }

  function scrollShelf(direction: -1 | 1) {
    const shelf = shelfRef.current;
    const firstCard = shelf?.querySelector<HTMLElement>(".shelf-card");
    if (!shelf || !firstCard) return;
    const nextIndex = Math.max(0, Math.min(shelfCards.length - shelfPageSize, shelfIndex + direction * shelfPageSize));
    shelf.scrollTo({ left: nextIndex * (firstCard.offsetWidth + 18), behavior: "smooth" });
    setShelfIndex(nextIndex);
    track("shelf_scrolled", { direction: direction === 1 ? "next" : "previous" });
  }

  function syncShelfIndex() {
    const shelf = shelfRef.current;
    const firstCard = shelf?.querySelector<HTMLElement>(".shelf-card");
    if (!shelf || !firstCard) return;
    setShelfIndex(Math.round(shelf.scrollLeft / (firstCard.offsetWidth + 18)));
  }

  return (
    <main id="top" className="home-page">
      <ClubHeader />

      <section className="hero hero-v2 section-shell">
        <div className="hero-copy">
          <p className="eyebrow"><Sparkles size={14} /> THE POKÉMON COLLECTORS’ BUYING CLUB</p>
          <h1>Collect more.<br /><em>Spend less.</em></h1>
          <p className="hero-lede">Buy graded Pokémon cards below market prices. Trade eligible slabs for up to 100% of fair market value in club credit. Unlock exclusive drops and member benefits.</p>
          <div className="hero-actions"><Link className="button" href="/shop">Explore member deals <ArrowRight size={16} /></Link><a className="text-button" href="#how">How membership works <ArrowRight size={15} /></a></div>
          <p className="hero-membership-note">{annualMembership.display}/year founding membership · Card purchases sold separately</p>
        </div>

        <div className="hero-visual" aria-label="Curated graded card display">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="slab slab-back">
            <div className="slab-label"><span>ARCHIVE</span><b>SPECIMEN 02</b><small>SLAB SUPPLY CO.</small></div>
            <div className="card-art art-two"><span>02</span></div>
          </div>
          <div className="slab slab-front">
            <div className="slab-label"><span>ARCHIVE</span><b>SPECIMEN 01</b><small>SLAB SUPPLY CO.</small></div>
            <div className="card-art art-one"><span className="art-star">✦</span><b>FIRST EDITION</b><small>MEMBER SHELF</small></div>
            <div className="slab-bottom"><span>Member shelf</span><b>$148</b><small>verified retail: $172</small></div>
          </div>
        </div>

      </section>

      <section className="principle-strip" aria-label="Our operating principles">
        <span>BELOW-RETAIL MEMBER PRICING</span><i>✦</i><span>UP TO FULL VALUE IN TRADE CREDIT</span><i>✦</i><span>EXCLUSIVE MONTHLY GRAIL DROPS + MEMBER BENEFITS</span>
      </section>

      <section className="shelf-section" id="sample-shelf">
        <div className="section-shell">
          <div className="shelf-heading">
            <div><p className="eyebrow">On the member shelf</p><h2>Cards worth collecting.<br /><em>Prices worth joining for.</em></h2></div>
            <div className="shelf-heading-side"><div className="shelf-controls" aria-label="Browse member shelf"><button type="button" onClick={() => scrollShelf(-1)} aria-label="Previous cards" disabled={shelfIndex === 0}><ArrowLeft /></button><button type="button" onClick={() => scrollShelf(1)} aria-label="Next cards" disabled={shelfIndex >= shelfCards.length - shelfPageSize}><ArrowRight /></button></div></div>
          </div>
          <div className="shelf-grid" ref={shelfRef} onScroll={syncShelfIndex}>
            {shelfCards.map((card) => <article className="shelf-card" key={card.name}>
              <div className="shelf-art"><img src={card.image} alt={card.alt} /><span className="shelf-badge">Member shelf</span></div>
              <div className="shelf-meta"><span className="shelf-kicker">{card.kicker}</span><h3>{card.name}</h3><CardPricing retail={card.retail} member={card.member} savings={card.savings} /></div>
              <button className="button button-outline" type="button" onClick={() => expressShelfInterest(card.interest)}>Get member access <ArrowRight size={15} /></button>
            </article>)}
          </div>
          <p className="shelf-note">Illustrative member-pricing examples, not available inventory or live offers. Market reference snapshot: November 15, 2026. Values are rounded from recent completed-sale data and current market estimates from <a href="https://www.pricecharting.com/game/pokemon-jungle/snorlax-11" target="_blank" rel="noreferrer">PriceCharting</a> and <a href="https://slabline.ai/cards/2023-scarlet-violet-151-charizard-ex-199-psa-10" target="_blank" rel="noreferrer">Slabline</a>. Exact grades, copies, and values vary by drop.</p>
        </div>
      </section>

      <section className="section-shell how-section" id="how">
        <div className="section-heading">
          <p className="eyebrow">The model</p>
          <h2>Better buys.<br /><em>Better trades.</em></h2>
        </div>
        <div className="benefit-grid">
          <article className="benefit-card dark-card">
            <span className="card-number">01</span>
            <div className="benefit-icon"><Gem /></div>
            <div className="benefit-graphic buy-graphic" aria-hidden="true">
              <div className="graphic-slab graphic-slab-back"><span /></div>
              <div className="graphic-slab graphic-slab-front"><span>✦</span></div>
              <div className="price-ticket"><small>RETAIL</small><s>$172</s><b>$148</b><span>MEMBER</span></div>
            </div>
            <h3>Member pricing<br />below retail</h3>
            <p>Shop a curated selection of graded Pokémon cards at prices built for our members, not traditional retail markups.</p>
            <Link className="text-button" href="/shop">Shop now <ArrowRight size={15} /></Link>
          </article>
          <article className="benefit-card light-card">
            <span className="card-number">02</span>
            <div className="benefit-icon"><ArrowDownRight /></div>
            <div className="benefit-graphic trade-graphic" aria-hidden="true">
              <div className="graphic-slab trade-slab"><span>09</span></div>
              <ArrowRight />
              <div className="credit-coin"><strong>UP TO</strong><b>100%</b><span>CREDIT</span></div>
            </div>
            <h3>Trade toward<br />what’s next</h3>
            <p>Turn eligible graded cards into club credit toward your next find, with select cards qualifying for up to full fair market value.</p>
            <button className="text-button" type="button" onClick={openTrade}>Submit your trades <ArrowRight size={15} /></button>
          </article>
        </div>
      </section>

      <section className="promise-section" id="promise">
        <div className="section-shell promise-layout">
          <div className="promise-intro">
            <p className="eyebrow">Our promise</p>
            <h2>A better way<br /><em>to collect.</em></h2>
            <p className="promise-lede">We love this hobby. We just think it could be a little fairer.</p>
          </div>
          <div className="promise-model">
            <span>The model</span>
            <blockquote>Your membership helps us sell cards differently.</blockquote>
            <p>Instead of maximizing the margin on every slab, membership lets us operate on leaner card margins and return more value through member pricing and fair trade offers.</p>
            <a className="text-button promise-link" href="/promise">Our promise <ArrowRight size={15} /></a>
          </div>
        </div>
      </section>

      <section className="grail-section" id="grail-drops">
        <div className="section-shell grail-layout">
          <div className="grail-copy">
            <p className="eyebrow">Monthly grail drops</p>
            <h2>The cards you watch for.<br /><em>At member pricing.</em></h2>
            <p>Once a month, members get first access to a curated drop of standout graded Pokémon cards—vintage icons, scarce promos, and modern grails—all at member pricing.</p>
            <a className="button button-light" href="/join">Get drop access <ArrowRight size={16} /></a>
          </div>
          <div className="grail-visual" aria-label="A selection of graded cards from a monthly grail drop">
            <img className="grail-card grail-card-one" src="/cards/lugia-psa8-normalized.webp" alt="2000 Neo Genesis Lugia graded card" />
            <img className="grail-card grail-card-two" src="/cards/charizard-151-psa10-normalized.webp" alt="2023 151 Charizard ex graded card" />
            <img className="grail-card grail-card-three" src="/cards/pikachu-grey-felt-psa10-normalized.webp" alt="2023 Pikachu art promo graded card" />
            <div className="drop-seal"><span>DROP 01</span><b>MEMBERS</b><b>FIRST</b></div>
          </div>
        </div>
      </section>

      <section className="section-shell trade-process" id="trade-ins">
        <div className="trade-story">
          <div className="trade-copy">
            <p className="eyebrow">The trade-in desk</p>
            <h2>Trade what you have.<br /><em>Collect what you want.</em></h2>
            <p>Get up to 100% of fair market value in store credit on select eligible graded Pokémon cards.</p>
            <button className="button" type="button" onClick={openTrade}>Submit your trades <ArrowRight size={16} /></button>
          </div>
          <div className="trade-flow" aria-label="Trade approved graded cards for store credit">
            <div className="trade-flow-orbit" aria-hidden="true" />
            <div className="flow-item">
              <div className="flow-slab" aria-hidden="true"><small>SLAB SUPPLY CO.</small><span>09</span></div>
              <strong>Submit</strong>
            </div>
            <ArrowRight className="flow-arrow" aria-hidden="true" />
            <div className="flow-item">
              <div className="flow-credit" aria-hidden="true"><small>UP TO</small><b>100%</b><span>CREDIT</span></div>
              <strong>Credit</strong>
            </div>
            <ArrowRight className="flow-arrow" aria-hidden="true" />
            <div className="flow-item">
              <div className="flow-slab flow-slab-next" aria-hidden="true"><small>YOUR CHOICE</small><span>✦</span></div>
              <strong>Your next card</strong>
            </div>
          </div>
        </div>
        <div className="trade-eligibility">
          <span>Eligible graders</span>
          <p>Currently accepting eligible graded Pokémon cards from PSA, CGC, BGS, and select other grading companies.</p>
        </div>
        <TradeJourney />
        <p className="fine-print">All offers depend on eligibility, review, and approval. Store credit is not cash.</p>
      </section>

      <MembershipValueCalculator />

      <section className="membership-section" id="membership">
        <div className="section-shell membership-layout">
          <div className="membership-copy">
            <p className="eyebrow">Slab Supply Co. · Founding membership</p>
            <h2>One membership.<br /><em>More from every card.</em></h2>
            <p className="section-lede">One annual membership designed to deliver more value across the hobby.</p>
          </div>
          <div className="price-card">
            <div className="price-card-top"><span className="status-pill coral">founding annual price</span><div className="membership-emblem" aria-hidden="true"><i /><b>✦</b></div></div>
            <div className="price"><sup>$</sup><strong>{annualMembership.amount}</strong><span>/ year</span></div>
            <p>Member pricing, premium trade-in value, exclusive drops, and member benefits—built around collectors.</p>
            <ul>
              <li><Check /> Below-retail member pricing on eligible graded Pokémon cards.</li>
              <li><Check /> Premium trade-in credit, up to 100% of fair market value on eligible graded slabs.</li>
              <li><Check /> Exclusive monthly grail drops and member benefits—including one Collect-A-Con general-admission ticket each year.</li>
            </ul>
            <div className="membership-promise">
              <span>The Slab Supply Co. Promise</span>
              <p>Your annual membership supports leaner card margins, transparent pricing, and more value returned to collectors.</p>
            </div>
            <a className="button submit-button" href="/join">Become a member <ArrowRight size={17} /></a>
            <p className="fine-print membership-renewal">{annualMembership.display}/year, renewing annually until canceled. Card purchases, applicable taxes, and shipping are separate.</p>
          </div>
        </div>
      </section>

      <section className="faq-section" id="faq">
        <div className="section-shell faq-pack-layout">
          <div className="faq-intro">
            <p className="eyebrow">The collector’s guide</p>
            <h2>Know exactly<br /><em>how it works.</em></h2>
            <p>Membership, pricing, trade-ins, and member benefits—clear from the start.</p>
            <div className="faq-controls" aria-label="Browse questions">
              <button type="button" onClick={() => moveFaq(-1)} aria-label="Previous question"><ArrowLeft /></button>
              <button type="button" onClick={() => moveFaq(1)} aria-label="Next question"><ArrowRight /></button>
            </div>
            <button className="text-button faq-note-link" type="button" onClick={openNote}>Ask us something else <ArrowRight size={15} /></button>
          </div>
          <div className="faq-carousel">
            <div className="carousel-shadow carousel-shadow-one" aria-hidden="true" />
            <div className="carousel-shadow carousel-shadow-two" aria-hidden="true" />
            <article className="question-card" key={faqIndex} aria-live="polite">
              <div className="question-card-top"><span>SLAB SUPPLY CO. · COLLECTOR’S GUIDE</span></div>
              <div className="question-card-body">
                <span>{faqs[faqIndex].label}</span>
                <h3>{faqs[faqIndex].q}</h3>
                <p>{faqs[faqIndex].a}</p>
              </div>
              <div className="question-card-mark" aria-hidden="true">✦</div>
            </article>
            <div className="faq-dots" aria-label="Choose a question">
              {faqs.map((faq, index) => <button key={faq.q} type="button" className={index === faqIndex ? "active" : ""} onClick={() => chooseFaq(index)} aria-label={`Question ${index + 1}`} aria-current={index === faqIndex ? "true" : undefined} />)}
            </div>
          </div>
        </div>
      </section>

      <section className="final-cta">
        <div className="final-orbit" />
        <div className="section-shell final-content">
          <p className="eyebrow">The collection should keep moving</p><h2>Be there for<br /><em>the first drop.</em></h2>
          <p>Join the Pokémon collectors’ club for better card prices, premium trade-in value, exclusive monthly grail drops, and other member benefits.</p>
          <div className="final-actions"><a className="button button-light" href="/join">Become a member <ArrowRight size={17} /></a><Link className="button button-ghost" href="/shop">Explore member deals</Link></div>
        </div>
      </section>

      <footer>
        <div className="section-shell footer-top"><Logo /><p>The membership for graded Pokémon collectors.</p><div className="footer-links"><a href="/membership">Membership</a><a href="/help">Help</a><a href="/account">My account</a><a href="/promise">Our promise</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></div></div>
        <div className="section-shell footer-bottom"><p>© 2026 Slab Supply Co. All rights reserved.</p><p>Not affiliated with or endorsed by Nintendo, The Pokémon Company, Game Freak, Creatures, or any grading company. All trademarks belong to their respective owners.</p></div>
      </footer>

      <MobileAccountBar />

      {noteOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setNoteOpen(false); }}>
          <section className="trade-modal note-modal" role="dialog" aria-modal="true" aria-labelledby="note-title">
            <button className="modal-close" type="button" aria-label="Close note form" onClick={() => setNoteOpen(false)}><X /></button>
            {noteState === "success" ? (
              <div className="trade-success" role="status"><span className="success-icon"><Check /></span><p className="eyebrow">Note received</p><h2 id="note-title">We’re listening.</h2><p>{noteMessage}</p><button className="button" type="button" onClick={() => setNoteOpen(false)}>Done</button></div>
            ) : (
              <form onSubmit={submitNote}>
                <p className="eyebrow">A direct line</p><h2 id="note-title">What’s on your mind?</h2><p>Questions, requests, dream cards—send it our way.</p>
                <div className="field-row"><label><span>First name</span><input name="firstName" autoComplete="given-name" maxLength={60} required /></label><label><span>Email</span><input name="email" type="email" autoComplete="email" maxLength={160} required /></label></div>
                <label className="full-field"><span>Your note</span><textarea name="message" rows={6} maxLength={1600} placeholder="Tell us what you’re looking for…" required /></label>
                <label className="honeypot" aria-hidden="true">Company<input name="company" tabIndex={-1} autoComplete="off" /></label>
                <label className="consent"><input type="checkbox" name="consent" /><span>I agree to receive a reply about this note.</span></label>
                <button className="button submit-button" disabled={noteState === "submitting"} type="submit">{noteState === "submitting" ? "Sending…" : <>Send note <ArrowRight size={17} /></>}</button>
                {noteMessage && <p className="form-message error" role="alert">{noteMessage}</p>}
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
