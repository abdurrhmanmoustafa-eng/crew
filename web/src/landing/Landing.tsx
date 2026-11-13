import { useEffect, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Globe, Monitor, Smartphone } from 'lucide-react';
import { BotAvatar } from '../avatar/BotAvatar';
import { AppDemo } from './AppDemo';
import { Features, logo } from './Features';
import { useInView } from './hooks';

// The public landing page for Crew (served at /welcome; in the cloud, logged-out visitors land here).

const APP = '/app';
const SIGNUP = '/app?signup=1';

/** Plans shown on the page. Each plan's monthly AI allowance lives in the server (CREW_PLAN_LIMITS). */
const PLANS = [
  { id: 'pro', name: 'Pro', price: 30, lead: 'Includes:', points: ['Bots with their own computers', 'Connect hundreds of apps', 'Check-ins and schedules', 'Calls with your Bots', 'Desktop, web and phone apps', 'Monthly AI included'] },
  { id: 'extra', name: 'Extra', price: 100, lead: 'Everything in Pro, plus:', points: ['3.5× the AI of Pro', 'Group chats of Bots', 'Room for big, long-running jobs'], featured: true },
  { id: 'ultra', name: 'Ultra', price: 300, lead: 'Everything in Extra, plus:', points: ['10× the AI of Pro', 'Bots running around the clock', 'Made for teams and heavy daily use'] },
];

/** Ready-made jobs on the "Pick a job" section. */
const JOBS = [
  { name: 'Sales outreach', shape: 'bean', color: 'green', lead: 'Fill your pipeline while you sleep.', text: 'Finds companies that fit, looks up the right people, writes emails in your voice and lines them up for you to approve.', first: 'I found 18 new companies that match your best customers. Intro emails are drafted and waiting for your ok.' },
  { name: 'Research', shape: 'dome', color: 'blue', lead: 'Answers with sources, not guesses.', text: 'Reads the web, reports and your files, compares options and hands back a clear summary with links.', first: 'I compared the 5 top CRMs on price, features and reviews. HubSpot wins for a team your size. Table attached.' },
  { name: 'Inbox', shape: 'hex', color: 'orange', lead: 'Inbox zero, every day.', text: 'Sorts new mail, archives the noise, drafts replies in your voice and flags only what truly needs you.', first: '31 newsletters archived, 6 replies drafted, and 2 emails flagged that need you today.' },
  { name: 'Finance', shape: 'tv', color: 'red', lead: 'Books that close themselves.', text: 'Matches transactions, files receipts, chases unpaid invoices and sends you a short summary each week.', first: 'October is reconciled. 4 invoices were overdue, so I sent friendly reminders. 2 are already paid.' },
  { name: 'Recruiting', shape: 'pill', color: 'cyan', lead: 'A shortlist by Friday.', text: 'Writes the job post, screens applicants against what matters to you and books calls with the best ones.', first: '42 people applied. These 6 fit best. I booked calls with the top 3 for Thursday.' },
  { name: 'Social media', shape: 'pod', color: 'magenta', lead: 'Always something good to post.', text: 'Turns your news and notes into posts for each network, schedules them and reports what worked.', first: 'Next week’s 5 posts are written and scheduled. Tuesday’s did 3× your usual reach.' },
  { name: 'Support', shape: 'bean', color: 'yellow', lead: 'Happy customers, faster.', text: 'Answers common questions, sorts the queue, and drafts replies to the tricky ones for you to check.', first: 'I answered 23 tickets overnight. 3 need you, and I drafted a reply for each.' },
  { name: 'Chief of staff', shape: 'pod', color: 'violet', lead: 'Your day, handled.', text: 'Plans your calendar, preps your meetings, follows up afterwards and keeps every loose end tied.', first: 'Your day is planned. I moved the 3pm, prepped notes for the 10am, and sent yesterday’s follow-ups.' },
];

const FAQ = [
  { q: 'How is Crew different from a chat assistant?', a: 'A chat assistant answers questions. A Crew Bot takes on a job. Each Bot has its own computer, connects to your apps, works on a schedule and keeps going even when you close your laptop.' },
  { q: 'Do I need my own AI keys?', a: 'No. Every plan includes a monthly AI allowance, so you can start straight away. If you run Crew on your own computer, you can bring your own keys instead.' },
  { q: 'Where can I talk to my Bots?', a: 'In the Crew app on Windows, in your browser, and on your phone. You can also call your Bots, and they can call you.' },
  { q: 'Can Bots work together?', a: 'Yes. Put several Bots in a group chat and they split the work, share notes and hand off to each other. You see every step.' },
  { q: 'What happens when I use up my AI allowance?', a: 'Your Bots pause until the next month, or you can move to a bigger plan. Nothing is ever charged without you choosing it.' },
  { q: 'Is my data safe?', a: 'Each Bot works in its own isolated computer. Connected apps use secure sign-in, and you can disconnect them any time. Bots ask before doing anything they can’t undo.' },
];

const APPS: [string, string][] = [
  ['Gmail', 'gmail.png'], ['Google Calendar', 'gcal.png'], ['Slack', 'slack.png'], ['Notion', 'notion.png'], ['GitHub', 'github.svg'],
  ['Google Sheets', 'gsheets.png'], ['Linear', 'linear.png'], ['HubSpot', 'hubspot.svg'], ['Google Drive', 'gdrive.png'], ['Figma', 'figma.svg'],
  ['Jira', 'jira.svg'], ['Trello', 'trello.svg'], ['Airtable', 'airtable.svg'], ['Zoom', 'zoom.svg'], ['Stripe', 'stripe.svg'],
  ['Shopify', 'shopify.svg'], ['Asana', 'asana.svg'], ['Dropbox', 'dropbox.png'], ['Discord', 'discord.svg'], ['WhatsApp', 'whatsapp.svg'],
];

/** The parade of Crew robots under "Work with Bots like teammates". */
const PARADE = [
  { shape: 'bean', color: 'brown' }, { shape: 'tv', color: 'red' }, { shape: 'hex', color: 'orange' }, { shape: 'dome', color: 'yellow' },
  { shape: 'pill', color: 'green' }, { shape: 'bean', color: 'cyan' }, { shape: 'pod', color: 'blue' }, { shape: 'hex', color: 'violet' }, { shape: 'tv', color: 'magenta' },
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
    ['Bots', '#jobs'],
    ['Pricing', '#pricing'],
    ['Download', '#download'],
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
          <a className="lp-btn lp-btn--outline" href={APP}>Log in</a>
          <a className="lp-btn lp-btn--light" href={SIGNUP}>Get started</a>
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
      <div className="lp-wrap lp-hero__inner">
        <a className="lp-announce" href="#pricing">Crew is here. See the plans <ArrowRight size={14} /></a>
        <h1>
          Meet <span className="lp-hero__mark"><BotAvatar shape="pod" color="black" size={76} mood="happy" /></span> Crew
        </h1>
        <p className="lp-lead">AI teammates that do real work. Bots get their own computer, use your apps, and come back with the job done.</p>
        <div className="lp-hero__cta">
          <a className="lp-btn lp-btn--light lp-btn--lg" href={SIGNUP}>Get started</a>
          <a className="lp-btn lp-btn--dim lp-btn--lg" href="#download">Download</a>
        </div>
      </div>
      <div className="lp-wrap lp-wrap--wide lp-hero__demo"><AppDemo /></div>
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

/** "Work with Bots like teammates": a parade of robots, then a giant one peeking up from a colored panel. */
function Teammates() {
  const [ref, inView] = useInView<HTMLDivElement>(0.25);
  return (
    <section className="lp-section lp-team">
      <div className="lp-wrap lp-split">
        <h2 className="lp-h2-left">Work with Bots<br />like teammates</h2>
        <div className="lp-split__text">
          <p>Message a Bot the way you’d message a coworker. Ask it something, hand it a project, or pull it into a group chat with other Bots.</p>
          <p>Bots carry a job from start to finish, learn how you like things done, and check with you before anything important.</p>
        </div>
      </div>
      <div className="lp-parade" aria-hidden>
        {PARADE.map((b, i) => (
          <span key={i} style={{ animationDelay: `${i * 0.18}s` }}><BotAvatar shape={b.shape} color={b.color} size={112} /></span>
        ))}
      </div>
      <div className="lp-wrap lp-wrap--wide">
        <div ref={ref} className={`lp-peek${inView ? ' is-in' : ''}`} aria-hidden>
          <div className="lp-peek__bot"><BotAvatar shape="pod" color="violet" size={620} /></div>
        </div>
      </div>
    </section>
  );
}

function Jobs() {
  const [i, setI] = useState(0);
  const job = JOBS[i];
  return (
    <section className="lp-section" id="jobs">
      <div className="lp-wrap lp-jobs">
        <div className="lp-jobs__pick">
          <h2 className="lp-h2-left">Pick a job for every Bot</h2>
          <div className="lp-jobs__chips">
            {JOBS.map((j, n) => (
              <button key={j.name} type="button" className={`lp-jobchip${n === i ? ' is-on' : ''}`} onClick={() => setI(n)}>
                {n === i && <BotAvatar shape={j.shape} color={j.color} size={20} />}{j.name}
              </button>
            ))}
          </div>
          <p className="lp-jobs__text"><b>{job.lead}</b> {job.text}</p>
          <a className="lp-btn lp-btn--dim" href={SIGNUP}>Make this Bot</a>
        </div>
        <div className="lp-jobs__show" key={job.name}>
          <BotAvatar shape={job.shape} color={job.color} size={180} mood="happy" />
          <div className="lp-jobs__msg">
            <small>{job.name} Bot · just now</small>
            <p>{job.first}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section className="lp-section" id="pricing">
      <div className="lp-wrap">
        <div className="lp-head">
          <h2>Pricing</h2>
          <p className="lp-sub">Every plan includes the AI your Bots use. No keys to set up, no surprise bills.</p>
        </div>
        <div className="lp-plans">
          {PLANS.map((p) => (
            <article key={p.id} className={`lp-plan${p.featured ? ' is-featured' : ''}`}>
              <h3>{p.name}</h3>
              <p className="lp-plan__price"><b>${p.price}</b><span>/ month</span></p>
              <small className="lp-plan__bill">Billed monthly</small>
              <a className={`lp-btn ${p.featured ? 'lp-btn--light' : 'lp-btn--dim'}`} href={`${SIGNUP}&plan=${p.id}`}>Get {p.name}</a>
              <p className="lp-plan__lead">{p.lead}</p>
              <ul>
                {p.points.map((x) => <li key={x}><Check size={16} /> {x}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Download() {
  const ways = [
    { icon: <Monitor size={22} />, name: 'Windows', note: 'Windows 10 and 11', cta: 'Coming soon', href: undefined },
    { icon: <Globe size={22} />, name: 'Web', note: 'Any modern browser', cta: 'Open Crew', href: APP },
    { icon: <Smartphone size={22} />, name: 'iPhone & Android', note: 'Chat and call your Bots', cta: 'Coming soon', href: undefined },
  ];
  return (
    <section className="lp-section" id="download">
      <div className="lp-wrap">
        <div className="lp-head">
          <h2>Crew, wherever you are</h2>
          <p className="lp-sub">Your whole team, on your desk and in your pocket.</p>
        </div>
        <div className="lp-dl">
          {ways.map((w) => (
            <div key={w.name} className="lp-dl__item">
              <span className="lp-dl__icon">{w.icon}</span>
              <b>{w.name}</b>
              <small>{w.note}</small>
              {w.href ? <a className="lp-btn lp-btn--light" href={w.href}>{w.cta}</a> : <span className="lp-btn lp-btn--dim is-off">{w.cta}</span>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section className="lp-section" id="faq">
      <div className="lp-wrap lp-faqwrap">
        <h2 className="lp-h2-left">FAQs</h2>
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
        <BotAvatar shape="bean" color="green" size={64} />
        <BotAvatar shape="hex" color="orange" size={76} />
        <BotAvatar shape="pod" color="violet" size={96} mood="happy" />
        <BotAvatar shape="dome" color="blue" size={76} />
        <BotAvatar shape="tv" color="red" size={64} />
      </div>
      <h2>Meet your first Bot</h2>
      <p className="lp-sub">A teammate you can trust with real work.</p>
      <a className="lp-btn lp-btn--light lp-btn--lg" href={SIGNUP}>Get started</a>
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
          <a href="#download">Download</a>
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
        <Teammates />
        <Features />
        <Jobs />
        <Pricing />
        <Download />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  );
}
