import { useEffect, useState } from 'react';
import { CalendarClock, Check, ChevronDown, Globe, Monitor, Phone, PhoneCall, Plug, Smartphone, Sparkles, Users } from 'lucide-react';
import { BotAvatar } from '../avatar/BotAvatar';

// The public landing page for Crew (served at /welcome; in the cloud, logged-out visitors land here).

const APP = '/app';
const SIGNUP = '/app?signup=1';

/**
 * Plans shown on the page. The AI allowance for each plan id lives in the server (CREW_PLAN_LIMITS);
 * change the prices here when billing is set up.
 */
const PLANS = [
  { id: 'free', name: 'Free', price: 0, blurb: 'Try Crew and meet your first Bots.', points: ['A small monthly AI allowance', 'Every feature included', 'Web, desktop and phone apps'] },
  { id: 'starter', name: 'Starter', price: 15, blurb: 'For people who hand off real work.', points: ['5× the AI of Free', 'Calls with your Bots', 'Check-ins and schedules', 'Connect your apps'], featured: true },
  { id: 'pro', name: 'Pro', price: 50, blurb: 'A whole team that never logs off.', points: ['15× the AI of Free', 'Everything in Starter', 'Group chats of Bots', 'Made for heavy daily use'] },
];

const FEATURES = [
  { icon: Monitor, title: 'Uses a real computer', text: 'Every Bot has its own browser and desktop. It clicks, types and reads pages like you would, and you can watch live.' },
  { icon: Plug, title: 'Connects to your apps', text: 'Gmail, Calendar, Slack, Notion, GitHub and hundreds more. Bots read, draft and act where your work already lives.' },
  { icon: PhoneCall, title: 'Calls you when it matters', text: 'Talk to a Bot like a teammate. It can ring your phone with an update, or you can call it from anywhere.' },
  { icon: CalendarClock, title: 'Always on', text: 'Set check-ins and schedules. Bots keep working while you sleep and report back in the morning.' },
  { icon: Users, title: 'Bots work together', text: 'Put Bots in a group chat. A researcher, a writer and an analyst can split a job and hand work to each other.' },
  { icon: Sparkles, title: 'Learns how you work', text: 'Bots remember your preferences, files and feedback, so every task goes a little smoother than the last.' },
];

const STEPS = [
  { bot: { shape: 'bean', color: 'green' }, title: 'Make a Bot', text: 'Give it a name, a look and a job, like “research leads” or “keep my inbox at zero”.' },
  { bot: { shape: 'hex', color: 'orange' }, title: 'Hand it work', text: 'Message it like a person. Attach files, connect apps, or let it figure out the steps.' },
  { bot: { shape: 'dome', color: 'blue' }, title: 'Get it done', text: 'Your Bot works on its own computer, asks when it’s stuck, and tells you when it’s finished.' },
];

const FAQ = [
  { q: 'What is a Bot?', a: 'A Bot is an AI teammate with its own computer, memory and job. You chat with it, call it, or schedule it, and it does the work: browsing, writing, organizing, and using your connected apps.' },
  { q: 'Do I need my own AI keys?', a: 'No. Every plan includes a monthly AI allowance, so you can start straight away. If you run Crew on your own computer, you can bring your own keys instead.' },
  { q: 'Is my data safe?', a: 'Each Bot works in its own isolated computer. Connected apps use secure sign-in, and you can disconnect them at any time. Bots ask before doing anything they can’t undo.' },
  { q: 'Which devices does it work on?', a: 'Crew runs in your browser, as a desktop app for Windows, and on your phone. Your Bots and chats stay in sync everywhere.' },
  { q: 'What happens when I use up my AI allowance?', a: 'Your Bots pause until the next month, or you can move to a bigger plan. Nothing is ever charged without you choosing it.' },
];

// Robots floating around the hero (percent position, size, look, tilt, delay).
const FLOATERS = [
  { x: 4, y: 14, s: 92, shape: 'bean', color: 'green', r: -10, d: 0 },
  { x: 86, y: 8, s: 80, shape: 'hex', color: 'orange', r: 12, d: 0.6 },
  { x: 10, y: 62, s: 70, shape: 'tv', color: 'red', r: -14, d: 1.2 },
  { x: 90, y: 56, s: 96, shape: 'dome', color: 'blue', r: 8, d: 0.3 },
  { x: 76, y: 88, s: 64, shape: 'pod', color: 'magenta', r: -6, d: 0.9 },
  { x: 22, y: 92, s: 58, shape: 'pill', color: 'violet', r: 6, d: 1.5 },
];

function Logo() {
  return (
    <a className="lp-logo" href="#top" aria-label="Crew home">
      <BotAvatar shape="pod" color="black" size={30} />
      <span>Crew</span>
    </a>
  );
}

function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const links = [
    ['Features', '#features'],
    ['How it works', '#how'],
    ['Pricing', '#pricing'],
    ['FAQ', '#faq'],
  ];
  return (
    <header className={`lp-nav${scrolled ? ' is-scrolled' : ''}`}>
      <div className="lp-wrap lp-nav__inner">
        <Logo />
        <nav className="lp-nav__links" aria-label="Main">
          {links.map(([l, h]) => <a key={h} href={h}>{l}</a>)}
        </nav>
        <div className="lp-nav__cta">
          <a className="lp-btn lp-btn--ghost" href={APP}>Log in</a>
          <a className="lp-btn lp-btn--dark" href={SIGNUP}>Get started</a>
          <button type="button" className="lp-burger" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span /><span />
          </button>
        </div>
      </div>
      {open && (
        <div className="lp-nav__sheet" onClick={() => setOpen(false)}>
          {links.map(([l, h]) => <a key={h} href={h}>{l}</a>)}
          <a href={APP}>Log in</a>
        </div>
      )}
    </header>
  );
}

/** A small picture of the app: Bots on the left, a chat with one at work on the right. */
function AppPreview() {
  const bots = [
    { name: 'Scout', shape: 'bean', color: 'green', line: 'Found 24 leads in fintech', on: true },
    { name: 'Inbox', shape: 'hex', color: 'orange', line: 'Drafted 6 replies for you' },
    { name: 'Ledger', shape: 'tv', color: 'red', line: 'Invoices are reconciled' },
    { name: 'Pixel', shape: 'dome', color: 'blue', line: 'Working…', busy: true },
  ];
  return (
    <div className="lp-preview" aria-hidden>
      <div className="lp-preview__bar"><i /><i /><i /></div>
      <div className="lp-preview__body">
        <aside className="lp-preview__side">
          {bots.map((b) => (
            <div key={b.name} className={`lp-pbot${b.on ? ' is-on' : ''}`}>
              <span className="lp-pbot__av">
                <BotAvatar shape={b.shape} color={b.color} size={30} />
                {b.busy && <span className="lp-dot" />}
              </span>
              <span className="lp-pbot__text"><b>{b.name}</b><small>{b.line}</small></span>
            </div>
          ))}
        </aside>
        <div className="lp-preview__chat">
          <div className="lp-msg lp-msg--me">Find fintech startups in Berlin that raised a Series A this year and add them to my sheet.</div>
          <div className="lp-steps">
            <span><Check size={13} /> Searched 3 funding databases</span>
            <span><Check size={13} /> Checked 41 company websites</span>
            <span><Check size={13} /> Added rows to “Leads 2026”</span>
          </div>
          <div className="lp-msg lp-msg--bot">
            <BotAvatar shape="bean" color="green" size={24} mood="happy" />
            <span>Done! I found <b>24 companies</b> and added them with founders, round size and a contact email. Want me to draft intro emails?</span>
          </div>
          <div className="lp-composer">Message Scout…<span className="lp-send" /></div>
        </div>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="lp-hero" id="top">
      {FLOATERS.map((f, i) => (
        <span key={i} className="lp-float" style={{ left: `${f.x}%`, top: `${f.y}%`, ['--r' as string]: `${f.r}deg`, animationDelay: `${f.d}s` }}>
          <BotAvatar shape={f.shape} color={f.color} size={f.s} />
        </span>
      ))}
      <div className="lp-wrap lp-hero__inner">
        <div className="lp-hero__bots" aria-hidden>
          <BotAvatar shape="bean" color="green" size={52} />
          <BotAvatar shape="hex" color="orange" size={64} />
          <BotAvatar shape="dome" color="blue" size={52} />
        </div>
        <span className="lp-pill"><Sparkles size={14} /> AI teammates that actually do the work</span>
        <h1>Your team of always‑on Bots.</h1>
        <p className="lp-lead">Crew gives you AI Bots with their own computers. They browse, write, organize and use your apps, call you with updates, and keep going while you’re away.</p>
        <div className="lp-hero__cta">
          <a className="lp-btn lp-btn--dark lp-btn--lg" href={SIGNUP}>Get started free</a>
          <a className="lp-btn lp-btn--soft lp-btn--lg" href="#how">See how it works</a>
        </div>
        <p className="lp-note">Free plan · No card needed</p>
      </div>
      <div className="lp-wrap"><AppPreview /></div>
    </section>
  );
}

function Apps() {
  const apps = ['Gmail', 'Google Calendar', 'Slack', 'Notion', 'GitHub', 'Google Sheets', 'Linear', 'HubSpot', 'Outlook', 'Dropbox', 'Trello', 'Airtable'];
  return (
    <section className="lp-apps">
      <p>Works with the apps you already use</p>
      <div className="lp-marquee">
        <div className="lp-marquee__track">
          {[...apps, ...apps].map((a, i) => <span key={i} className="lp-chip">{a}</span>)}
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section className="lp-section" id="features">
      <div className="lp-wrap">
        <h2>Not a chatbot. A teammate.</h2>
        <p className="lp-sub">Bots don’t just answer questions. They take a job and see it through.</p>
        <div className="lp-grid">
          {FEATURES.map(({ icon: I, title, text }) => (
            <article key={title} className="lp-card">
              <span className="lp-card__icon"><I size={20} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function How() {
  return (
    <section className="lp-section lp-section--tint" id="how">
      <div className="lp-wrap">
        <h2>Up and running in a minute</h2>
        <p className="lp-sub">No setup, no prompts to learn. Just tell a Bot what you need.</p>
        <ol className="lp-steps3">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <BotAvatar shape={s.bot.shape} color={s.bot.color} size={64} />
              <span className="lp-num">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function PhoneSection() {
  return (
    <section className="lp-section">
      <div className="lp-wrap lp-split">
        <div>
          <h2>Your Bots, in your pocket</h2>
          <p className="lp-sub lp-sub--left">Chat with your Bots from the phone app, call them hands‑free while you walk, and get a ring when one needs a decision.</p>
          <ul className="lp-list">
            <li><Phone size={18} /> Natural voice calls, both ways</li>
            <li><Smartphone size={18} /> Light and dark, on iPhone and Android</li>
            <li><Globe size={18} /> Watch your Bot’s browser live</li>
          </ul>
        </div>
        <div className="lp-phone" aria-hidden>
          <div className="lp-phone__screen">
            <span className="lp-phone__label">Incoming call</span>
            <BotAvatar shape="hex" color="orange" size={120} mood="happy" />
            <b>Inbox</b>
            <small>“Your flight moved to 9:40. Want me to tell the team?”</small>
            <div className="lp-phone__btns">
              <span className="lp-call lp-call--no"><Phone size={22} /></span>
              <span className="lp-call lp-call--yes"><Phone size={22} /></span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section className="lp-section lp-section--tint" id="pricing">
      <div className="lp-wrap">
        <h2>Simple pricing, AI included</h2>
        <p className="lp-sub">Every plan includes the AI your Bots use. No keys, no surprise bills.</p>
        <div className="lp-plans">
          {PLANS.map((p) => (
            <article key={p.id} className={`lp-plan${p.featured ? ' is-featured' : ''}`}>
              {p.featured && <span className="lp-plan__tag">Most popular</span>}
              <h3>{p.name}</h3>
              <p className="lp-plan__price"><b>${p.price}</b><span>/month</span></p>
              <p className="lp-plan__blurb">{p.blurb}</p>
              <ul>
                {p.points.map((x) => <li key={x}><Check size={16} /> {x}</li>)}
              </ul>
              <a className={`lp-btn ${p.featured ? 'lp-btn--dark' : 'lp-btn--soft'}`} href={`${SIGNUP}&plan=${p.id}`}>{p.price === 0 ? 'Start free' : `Choose ${p.name}`}</a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="lp-section" id="faq">
      <div className="lp-wrap lp-wrap--narrow">
        <h2>Questions</h2>
        <div className="lp-faq">
          {FAQ.map((f, i) => (
            <div key={f.q} className={`lp-faq__item${open === i ? ' is-open' : ''}`}>
              <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                {f.q}<ChevronDown size={18} />
              </button>
              {open === i && <p>{f.a}</p>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="lp-final">
      <div className="lp-final__bots">
        <BotAvatar shape="bean" color="green" size={60} />
        <BotAvatar shape="hex" color="orange" size={72} />
        <BotAvatar shape="pod" color="black" size={92} mood="happy" />
        <BotAvatar shape="dome" color="blue" size={72} />
        <BotAvatar shape="tv" color="red" size={60} />
      </div>
      <h2>Meet your Crew.</h2>
      <p className="lp-sub">Make your first Bot in under a minute.</p>
      <a className="lp-btn lp-btn--dark lp-btn--lg" href={SIGNUP}>Get started free</a>
    </section>
  );
}

function Footer() {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap lp-footer__inner">
        <Logo />
        <nav aria-label="Footer">
          <a href="#features">Features</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQ</a>
          <a href={APP}>Log in</a>
        </nav>
        <small>© {new Date().getFullYear()} Crew</small>
      </div>
    </footer>
  );
}

export function Landing() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <Apps />
        <Features />
        <How />
        <PhoneSection />
        <Pricing />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  );
}
