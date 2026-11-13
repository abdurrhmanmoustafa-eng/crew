import type { ReactNode } from 'react';
import { CalendarClock, Check, Lock, Mic, Monitor, Moon, Phone, PhoneCall, Plug, Sparkles, Sun, Users, Brain } from 'lucide-react';
import { BotAvatar } from '../avatar/BotAvatar';
import { useInView, useStep } from './hooks';

// Six features, each with a small animated picture that plays while it's on screen.

export const logo = (f: string) => `/apps/${f}`;

function Row({ id, icon, kicker, title, text, points, flip, children }: { id?: string; icon: ReactNode; kicker: string; title: string; text: string; points: string[]; flip?: boolean; children: (active: boolean) => ReactNode }) {
  const [ref, inView] = useInView<HTMLDivElement>(0.35);
  return (
    <div id={id} ref={ref} className={`lp-feat${flip ? ' is-flip' : ''}${inView ? ' is-in' : ''}`}>
      <div className="lp-feat__copy">
        <span className="lp-kicker">{icon}{kicker}</span>
        <h3>{title}</h3>
        <p>{text}</p>
        <ul>{points.map((p) => <li key={p}><Check size={16} /> {p}</li>)}</ul>
      </div>
      <div className="lp-feat__stage">{children(inView)}</div>
    </div>
  );
}

/* 1. A Bot driving its own browser: types a search, opens a result, saves it. */
function ComputerPreview({ on }: { on: boolean }) {
  const s = useStep(6, [1400, 1300, 1100, 1200, 1300, 1600], on);
  const query = 'climate tech seed rounds 2026';
  const typed = s === 0 ? '' : s === 1 ? query.slice(0, 16) : query;
  const cursor = [[46, 18], [46, 18], [62, 18], [30, 52], [30, 52], [78, 88]][s];
  return (
    <div className="pv-browser">
      <div className="pv-browser__top">
        <span className="pv-lights"><i /><i /><i /></span>
        <span className="pv-url"><Lock size={11} /> search.example.com</span>
        <span className="pv-live"><span className="lp-dot lp-dot--static" /> Scout is browsing</span>
      </div>
      <div className="pv-browser__page">
        <div className="pv-search">{typed}<span className={`pv-caret${s < 2 ? ' is-on' : ''}`} /></div>
        <div className={`pv-results${s >= 2 ? ' is-on' : ''}`}>
          {['Northwind Energy raises $4M seed', 'Carbonlake closes $6.5M round', 'Tidal Grid lands $3M from…'].map((r, i) => (
            <div key={r} className={`pv-result${s >= 3 && i === 0 ? ' is-picked' : ''}`}>
              <b>{r}</b>
              <span /><span className="short" />
            </div>
          ))}
        </div>
        <div className={`pv-toast${s >= 4 ? ' is-on' : ''}`}><Check size={14} /> Saved 3 companies to “Leads 2026”</div>
        <svg className="pv-cursor" style={{ left: `${cursor[0]}%`, top: `${cursor[1]}%` }} width="22" height="22" viewBox="0 0 24 24" aria-hidden>
          <path d="M4 3l7 17 2.5-7L21 10.5z" fill="#0b0b0d" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
        {s === 3 && <span className="pv-click" style={{ left: `${cursor[0]}%`, top: `${cursor[1]}%` }} />}
      </div>
    </div>
  );
}

/* 2. Apps around a Bot; a pulse travels to each app as the Bot uses it. */
const HUB = [
  { f: 'gmail.png', name: 'Gmail', did: 'Read 12 new emails' },
  { f: 'slack.png', name: 'Slack', did: 'Posted the update in #sales' },
  { f: 'notion.png', name: 'Notion', did: 'Updated the roadmap page' },
  { f: 'github.svg', name: 'GitHub', did: 'Opened a pull request' },
  { f: 'gcal.png', name: 'Calendar', did: 'Booked Thursday 2pm' },
  { f: 'gsheets.png', name: 'Sheets', did: 'Added 24 rows' },
  { f: 'linear.png', name: 'Linear', did: 'Filed 3 bugs' },
  { f: 'hubspot.svg', name: 'HubSpot', did: 'Logged the call notes' },
];
function AppsPreview({ on }: { on: boolean }) {
  const s = useStep(HUB.length, 1500, on);
  const R = 39;
  return (
    <div className="pv-hub">
      <svg className="pv-hub__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {HUB.map((_, i) => {
          const a = (i / HUB.length) * Math.PI * 2 - Math.PI / 2;
          return <line key={i} x1="50" y1="50" x2={50 + R * Math.cos(a)} y2={50 + R * Math.sin(a)} className={i === s ? 'is-on' : ''} />;
        })}
      </svg>
      {HUB.map((h, i) => {
        const a = (i / HUB.length) * Math.PI * 2 - Math.PI / 2;
        return (
          <img key={h.f} src={logo(h.f)} alt={h.name} className={`pv-hub__app${i === s ? ' is-on' : ''}`} style={{ left: `${50 + R * Math.cos(a)}%`, top: `${50 + R * Math.sin(a)}%` }} />
        );
      })}
      <div className="pv-hub__core"><BotAvatar shape="hex" color="orange" size={84} mood="working" /></div>
      <div className="pv-hub__toast" key={s}>
        <img src={logo(HUB[s].f)} alt="" /> {HUB[s].did}
      </div>
    </div>
  );
}

/* 3. A phone getting a call from a Bot, picking up, and talking. */
function CallPreview({ on }: { on: boolean }) {
  const s = useStep(5, [2600, 1600, 1800, 1800, 2200], on);
  const ringing = s === 0;
  const lines = [
    'Hey! Your 3pm with Northwind just moved to tomorrow.',
    'Want me to tell the team and move the prep doc?',
    'Done. I also blocked an hour before it for you.',
  ];
  return (
    <div className="pv-phone">
      <div className="pv-phone__screen">
        <span className="pv-phone__notch" />
        <span className="pv-phone__status">{ringing ? 'Incoming call…' : `00:0${Math.min(9, s * 2 + 1)}`}</span>
        <div className={`pv-phone__av${ringing ? ' is-ringing' : ''}`}>
          <span className="ring" /><span className="ring ring--2" />
          <BotAvatar shape="pod" color="violet" size={110} mood={ringing ? 'idle' : 'happy'} />
        </div>
        <b>Atlas</b>
        <small>Your assistant Bot</small>
        {ringing ? (
          <div className="pv-phone__btns">
            <span className="pv-call pv-call--no"><Phone size={22} /></span>
            <span className="pv-call pv-call--yes"><Phone size={22} /></span>
          </div>
        ) : (
          <>
            <div className="pv-wave">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 6) * 0.09}s` }} />)}</div>
            <div className="pv-captions">
              {lines.slice(0, Math.min(3, s)).map((l) => <p key={l}>{l}</p>)}
            </div>
            <div className="pv-phone__btns pv-phone__btns--call">
              <span className="pv-call pv-call--soft"><Mic size={20} /></span>
              <span className="pv-call pv-call--no"><Phone size={22} /></span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* 4. A day of check-ins ticking off, through the night and into the morning. */
const SCHEDULE = [
  { t: '7:00', label: 'Morning brief sent', bot: { shape: 'pod', color: 'violet' } },
  { t: '9:30', label: 'Inbox cleared to zero', bot: { shape: 'hex', color: 'orange' } },
  { t: '13:00', label: 'Competitor prices checked', bot: { shape: 'bean', color: 'green' } },
  { t: '18:00', label: 'Daily sales report posted', bot: { shape: 'tv', color: 'red' } },
  { t: '2:00', label: 'Backups verified overnight', bot: { shape: 'dome', color: 'blue' } },
];
function AlwaysOnPreview({ on }: { on: boolean }) {
  const s = useStep(SCHEDULE.length + 1, 1300, on);
  const night = s >= 4;
  return (
    <div className={`pv-day${night ? ' is-night' : ''}`}>
      <div className="pv-day__head">
        <span className="pv-day__sky">{night ? <Moon size={18} /> : <Sun size={18} />}</span>
        <b>{s >= SCHEDULE.length ? 'All done while you slept' : SCHEDULE[s].t}</b>
        <span className="pv-day__tag">Check-ins</span>
      </div>
      <ol className="pv-day__list">
        {SCHEDULE.map((x, i) => (
          <li key={x.t} className={i < s ? 'is-done' : i === s ? 'is-now' : ''}>
            <span className="pv-day__time">{x.t}</span>
            <BotAvatar shape={x.bot.shape} color={x.bot.color} size={28} mood={i === s ? 'working' : 'idle'} />
            <span className="pv-day__label">{x.label}</span>
            <span className="pv-day__mark">{i < s ? <Check size={14} /> : i === s ? <span className="lp-dot lp-dot--static" /> : null}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* 5. A group chat where Bots split a job and hand work to each other. */
const TEAM = [
  { who: 'Scout', shape: 'bean', color: 'green', text: 'I pulled pricing from 40 competitors. Notes are in the doc.' },
  { who: 'Ledger', shape: 'tv', color: 'red', text: 'Ran the numbers from Scout’s notes: the $30 tier wins.' },
  { who: 'Quill', shape: 'pill', color: 'magenta', text: 'Writing the launch post with both of those now ✍️' },
  { who: 'Quill', shape: 'pill', color: 'magenta', text: 'Draft is ready for you to review.' },
];
function TeamPreview({ on }: { on: boolean }) {
  const s = useStep(TEAM.length * 2 + 1, [700, 1300, 700, 1300, 700, 1300, 700, 1600, 1800], on);
  const shown = Math.floor(s / 2) + (s % 2 === 1 ? 1 : 0);
  const typing = s % 2 === 0 && s < TEAM.length * 2 ? TEAM[s / 2] : null;
  return (
    <div className="pv-group">
      <div className="pv-group__head">
        <span className="pv-group__avs">
          <BotAvatar shape="bean" color="green" size={24} />
          <BotAvatar shape="tv" color="red" size={24} />
          <BotAvatar shape="pill" color="magenta" size={24} />
        </span>
        <b>Launch plan</b><span>3 Bots · you</span>
      </div>
      <div className="pv-group__msgs">
        <div className="lp-msg lp-msg--me">Plan our pricing launch for Monday.</div>
        {TEAM.slice(0, shown).map((m, i) => (
          <div key={i} className="pv-gmsg">
            <BotAvatar shape={m.shape} color={m.color} size={26} />
            <div><small>{m.who}</small><p>{m.text}</p></div>
          </div>
        ))}
        {typing && (
          <div className="pv-gmsg">
            <BotAvatar shape={typing.shape} color={typing.color} size={26} mood="working" />
            <div><small>{typing.who}</small><p className="pv-typing"><i /><i /><i /></p></div>
          </div>
        )}
      </div>
    </div>
  );
}

/* 6. Memories collecting, then a Bot using them without being told. */
const MEMORIES = ['Prefers short emails', 'Signs off with “Cheers”', 'Standup is at 9:30', 'Leads go in “Leads 2026”', 'Never books Fridays'];
function MemoryPreview({ on }: { on: boolean }) {
  const s = useStep(MEMORIES.length + 3, [900, 900, 900, 900, 900, 1500, 2600, 1200], on);
  const shown = Math.min(MEMORIES.length, s);
  return (
    <div className="pv-mem">
      <div className="pv-mem__panel">
        <div className="pv-mem__head"><Brain size={16} /> What Inbox remembers</div>
        <div className="pv-mem__chips">
          {MEMORIES.slice(0, shown).map((m, i) => (
            <span key={m} className={`pv-chip${s > MEMORIES.length && (i === 0 || i === 1) ? ' is-used' : ''}`}><Sparkles size={12} /> {m}</span>
          ))}
        </div>
      </div>
      <div className={`pv-mem__reply${s > MEMORIES.length ? ' is-on' : ''}`}>
        <BotAvatar shape="hex" color="orange" size={34} mood="happy" />
        <div>
          <small>Inbox</small>
          <p>Replied to Dana in two lines and signed off with “Cheers”, the way you like it.</p>
        </div>
      </div>
    </div>
  );
}

export function Features() {
  return (
    <section className="lp-section" id="features">
      <div className="lp-wrap">
        <h2>Not a chatbot. A teammate.</h2>
        <p className="lp-sub">Bots don’t just answer questions. They take a job and see it through.</p>
        <div className="lp-feats">
          <Row icon={<Monitor size={15} />} kicker="Real computer" title="Every Bot has its own computer" text="Bots browse, click, type and read pages like a person would. Watch live, or take over any time." points={['Its own browser and desktop', 'Watch live from any device', 'Asks before anything it can’t undo']}>
            {(on) => <ComputerPreview on={on} />}
          </Row>
          <Row flip icon={<Plug size={15} />} kicker="Your apps" title="Works inside the apps you use" text="Connect Gmail, Slack, Notion, GitHub and hundreds more. Bots read, draft and act where your work already lives." points={['Hundreds of apps, secure sign-in', 'Disconnect anything in one click', 'Bots only touch what you allow']}>
            {(on) => <AppsPreview on={on} />}
          </Row>
          <Row icon={<PhoneCall size={15} />} kicker="Calls" title="Your Bots can call you" text="Talk to a Bot like a teammate. It rings your phone when something needs you, and you can call it from anywhere." points={['Natural voices, both ways', 'Hands-free while you walk or drive', 'Rings only when it matters']}>
            {(on) => <CallPreview on={on} />}
          </Row>
          <Row flip icon={<CalendarClock size={15} />} kicker="Always on" title="Works while you sleep" text="Set check-ins and schedules. Bots keep going day and night and have it all done by morning." points={['Daily, weekly or custom schedules', 'Morning briefs of what got done', 'Runs even when your laptop is closed']}>
            {(on) => <AlwaysOnPreview on={on} />}
          </Row>
          <Row icon={<Users size={15} />} kicker="Teamwork" title="Bots work together" text="Put Bots in a group chat. A researcher, an analyst and a writer split a job and hand work to each other." points={['Group chats with any Bots', 'They share notes and files', 'You step in only when needed']}>
            {(on) => <TeamPreview on={on} />}
          </Row>
          <Row flip icon={<Sparkles size={15} />} kicker="Memory" title="Learns how you work" text="Bots remember your preferences, people and files, so every task goes a little smoother than the last." points={['Remembers what you tell it', 'Picks up habits from feedback', 'See and edit its memory any time']}>
            {(on) => <MemoryPreview on={on} />}
          </Row>
        </div>
      </div>
    </section>
  );
}
