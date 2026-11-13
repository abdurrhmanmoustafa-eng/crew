import { useEffect, useState } from 'react';
import { Check, ChevronDown, Sparkles } from 'lucide-react';
import { BotAvatar } from '../avatar/BotAvatar';
import { AppDemo } from './AppDemo';
import { Features, logo } from './Features';

// The public landing page for Crew (served at /welcome; in the cloud, logged-out visitors land here).

const APP = '/app';
const SIGNUP = '/app?signup=1';

/** Plans shown on the page. Each plan's monthly AI allowance lives in the server (CREW_PLAN_LIMITS). */
const PLANS = [
  { id: 'pro', name: 'Pro', price: 30, blurb: 'For people who hand off real work.', points: ['A big monthly AI allowance', 'Unlimited Bots', 'Calls, check-ins and schedules', 'Web, desktop and phone apps'] },
  { id: 'extra', name: 'Extra', price: 100, blurb: 'For people who run on Bots all day.', points: ['3.5× the AI of Pro', 'Everything in Pro', 'Group chats of Bots', 'More room for big, long jobs'], featured: true },
  { id: 'ultra', name: 'Ultra', price: 300, blurb: 'A whole team that never logs off.', points: ['10× the AI of Pro', 'Everything in Extra', 'Bots running around the clock', 'Made for teams and heavy daily use'] },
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

const APPS: [string, string][] = [
  ['Gmail', 'gmail.png'], ['Google Calendar', 'gcal.png'], ['Slack', 'slack.png'], ['Notion', 'notion.png'], ['GitHub', 'github.svg'],
  ['Google Sheets', 'gsheets.png'], ['Linear', 'linear.png'], ['HubSpot', 'hubspot.svg'], ['Google Drive', 'gdrive.png'], ['Figma', 'figma.svg'],
  ['Jira', 'jira.svg'], ['Trello', 'trello.svg'], ['Airtable', 'airtable.svg'], ['Zoom', 'zoom.svg'], ['Stripe', 'stripe.svg'],
  ['Shopify', 'shopify.svg'], ['Asana', 'asana.svg'], ['Dropbox', 'dropbox.png'], ['Discord', 'discord.svg'], ['WhatsApp', 'whatsapp.svg'],
];

// Robots floating around the hero (percent position, size, look, tilt, delay).
const FLOATERS = [
  { x: 4, y: 14, s: 92, shape: 'bean', color: 'green', r: -10, d: 0 },
  { x: 86, y: 8, s: 80, shape: 'hex', color: 'orange', r: 12, d: 0.6 },
  { x: 6, y: 52, s: 70, shape: 'tv', color: 'red', r: -14, d: 1.2 },
  { x: 90, y: 46, s: 96, shape: 'dome', color: 'blue', r: 8, d: 0.3 },
  { x: 80, y: 90, s: 64, shape: 'pod', color: 'magenta', r: -6, d: 0.9 },
  { x: 14, y: 92, s: 58, shape: 'pill', color: 'violet', r: 6, d: 1.5 },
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
          <a className="lp-btn lp-btn--dark lp-btn--lg" href={SIGNUP}>Get started</a>
          <a className="lp-btn lp-btn--soft lp-btn--lg" href="#how">See how it works</a>
        </div>
        <p className="lp-note">Plans from $30 a month · Cancel any time</p>
      </div>
      <div className="lp-wrap lp-wrap--wide"><AppDemo /></div>
    </section>
  );
}

function Apps() {
  return (
    <section className="lp-apps">
      <p>Works with the apps you already use</p>
      <div className="lp-marquee">
        <div className="lp-marquee__track">
          {[...APPS, ...APPS].map(([name, file], i) => (
            <span key={i} className="lp-chip"><img src={logo(file)} alt="" width={24} height={24} />{name}</span>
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

function Pricing() {
  return (
    <section className="lp-section" id="pricing">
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
              <a className={`lp-btn ${p.featured ? 'lp-btn--dark' : 'lp-btn--soft'}`} href={`${SIGNUP}&plan=${p.id}`}>Choose {p.name}</a>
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
    <section className="lp-section lp-section--tint" id="faq">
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
      <a className="lp-btn lp-btn--dark lp-btn--lg" href={SIGNUP}>Get started</a>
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
        <Pricing />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  );
}
