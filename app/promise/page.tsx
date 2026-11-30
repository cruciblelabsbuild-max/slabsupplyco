import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { ClubHeader,ClubFooter } from "../../components/club/ClubShell";
import PromiseLetterReveal from "../../components/PromiseLetterReveal";
import FounderSignoff from '../../components/FounderSignoff';
import styles from './promise.module.css';
import letterStyles from '../../components/grails/grail-discovery.module.css';
import Logo from '../Logo';

export const metadata: Metadata = {
  title: "The Slab Supply Co. Promise",
  description: "Why Slab Supply Co. is building a fairer membership for graded-card collectors.",
};

const principles = [
  {
    number: "01",
    title: <>Collectors first.<br />Always.</>,
    body: "Whether you’re buying your first slab or completing a lifelong collection, you deserve the same care, respect, and opportunity. Collecting should be rewarding at every level.",
  },
  {
    number: "02",
    title: <>More value.<br />Less markup.</>,
    body: "We believe more of your money should go toward the cards you love. Membership allows us to keep prices lower and give more value back to collectors.",
  },
  {
    number: "03",
    title: <>No guesswork.<br />No gimmicks.</>,
    body: "Our prices are grounded in real market values. No inflated comparisons or misleading discounts. You should always know what you’re paying for and what it’s worth.",
  },
  {
    number: "04",
    title: <>A fair chance<br />for everyone.</>,
    body: "The most exciting cards shouldn’t always go to the fastest checkout or the biggest buyer. Thoughtful purchase limits help give more members a chance to find something special.",
  },
];

export default function PromisePage() {
  return <><ClubHeader/><main className="promise-page" id="club-main">

    <section className="promise-page-hero">
      <div className="section-shell promise-page-hero-inner">
        <p className="eyebrow">Our Promise</p>
        <h1>A better way<br /><em>to collect.</em></h1>
        <p>We love this hobby. We just think it could be a little fairer.</p>
        <div className="promise-page-seal" aria-hidden="true"><i /><b>✦</b><span>COLLECTORS<br />FIRST</span></div>
      </div>
    </section>

    <section className="promise-page-principles">
      <div className="section-shell">
        <div className="promise-principles-heading">
          <p className="eyebrow">Our principles</p>
          <h2>What we <em>stand for.</em></h2>
        </div>
        <div className={`promise-principles-grid ${styles.principles}`}>
          {principles.map((principle) => <article key={principle.number}>
            <span>{principle.number}</span>
            <h3>{principle.title}</h3>
            <p>{principle.body}</p>
          </article>)}
        </div>
      </div>
    </section>

    <section className={`promise-letter section-shell ${styles.letter}`}>
      <PromiseLetterReveal className={styles.paper}>
        <header className={`${letterStyles.letterhead} ${styles.letterhead}`}><Logo/><span className={styles.eyebrow}>From the Team</span></header>
        <h2 id="founder-letter-title" className={styles.letterTitle}>Why we started.</h2>
        <p className={letterStyles.salutation}>Dear fellow collectors,</p>
        <div className={letterStyles.narrative}>
        <p>There’s something special about collecting. Finding a card you’ve been searching for, rediscovering a childhood favorite, or finally adding that one piece you’ve always wanted to your collection.</p>
        <p>We started Slab Supply Co. because we wanted more of those moments.</p>
        <p>Somewhere along the way, collecting became more complicated and more expensive than we felt it needed to be. We wondered what it would look like if we built something around collectors instead.</p>
        <p>A membership where great cards come at better prices, the cards you already own can help you find your next favorite, and exceptional finds are within reach of more people.</p>
        <p>That’s the membership we’re building. It’s the one we’d want to join ourselves.</p>
        <p><strong>We’re here to make collecting more rewarding, for all of us.</strong></p>
        </div>
        <footer className={letterStyles.letterFooter}><div><span className={letterStyles.greeting}>Happy collecting,</span><FounderSignoff/></div></footer>
      </PromiseLetterReveal>
    </section>

    <section className="promise-page-close">
      <div className="promise-close-orbit" aria-hidden="true" />
      <div className="section-shell">
        <h2>More collecting.<br /><em>Less markup.</em></h2>
        <p>Join a membership built around collectors and the cards we love.</p>
        <a className="button button-light" href="/join">Become a member <ArrowRight size={16} /></a>
      </div>
    </section>
  </main><ClubFooter/></>;
}
