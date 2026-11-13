import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Loader2, Search } from 'lucide-react';
import { BotAvatar } from '../avatar/BotAvatar';

// A working mini Crew on the landing page: pick a Bot, send it a message, watch it work and reply.
// Everything is scripted in the browser; nothing is sent anywhere.

type Msg = { id: number; from: 'me' | 'bot'; text: string; steps?: string[]; done?: number };
type DemoBot = { id: string; name: string; shape: string; color: string; job: string; suggestions: string[]; reply: (q: string) => { steps: string[]; text: string } };

const BOTS: DemoBot[] = [
  {
    id: 'scout', name: 'Scout', shape: 'bean', color: 'green', job: 'Research',
    suggestions: ['Find 10 AI startups hiring in London', 'Compare the top 3 CRMs for a small team'],
    reply: (q) => ({
      steps: ['Searched the web and 3 databases', `Read ${18 + (q.length % 20)} pages`, 'Put the results in a table'],
      text: `Done! I looked into “${clip(q)}” and put the best results in a table with links and notes. Want me to add them to your sheet?`,
    }),
  },
  {
    id: 'inbox', name: 'Inbox', shape: 'hex', color: 'orange', job: 'Email',
    suggestions: ['Summarize my unread emails', 'Draft a polite no to the Friday meeting'],
    reply: (q) => ({
      steps: ['Opened Gmail', 'Read 23 new emails', /draft|reply|write/i.test(q) ? 'Wrote a draft' : 'Sorted them by priority'],
      text: /draft|reply|write/i.test(q)
        ? 'Here’s a draft: “Thanks for the invite! I can’t make Friday, but I’m happy to catch up async.” It’s saved in Gmail, ready to send.'
        : '3 need you today: a contract from Dana, an invoice question, and the launch date change. 20 others are newsletters and receipts, archived.',
    }),
  },
  {
    id: 'ledger', name: 'Ledger', shape: 'tv', color: 'red', job: 'Finance',
    suggestions: ['How much did we spend on software this month?', 'Chase unpaid invoices'],
    reply: (q) => ({
      steps: ['Opened QuickBooks', 'Matched 64 transactions', /chase|unpaid|invoice/i.test(q) ? 'Sent 4 friendly reminders' : 'Built a summary'],
      text: /chase|unpaid|invoice/i.test(q)
        ? '4 invoices were overdue ($6,240 total). I sent a friendly reminder for each and I’ll tell you when they’re paid.'
        : 'Software came to $1,184 this month, up 9%. The jump is two new design seats. Want a breakdown by tool?',
    }),
  },
  {
    id: 'pixel', name: 'Pixel', shape: 'dome', color: 'blue', job: 'Design',
    suggestions: ['Make 3 banner ideas for our launch', 'Resize our logo for every social site'],
    reply: (q) => ({
      steps: ['Opened Figma', 'Made 3 versions', 'Exported PNGs'],
      text: `Finished “${clip(q)}”. Three versions are in your Figma file and the PNGs are in Drive. My favorite is the second one.`,
    }),
  },
  {
    id: 'atlas', name: 'Atlas', shape: 'pod', color: 'violet', job: 'Chief of staff',
    suggestions: ['What’s on my plate today?', 'Move my 3pm to tomorrow'],
    reply: (q) => ({
      steps: ['Checked your calendar', 'Read your open tasks', /move|resched/i.test(q) ? 'Rescheduled and told everyone' : 'Ranked them by deadline'],
      text: /move|resched/i.test(q)
        ? 'Moved it to tomorrow at 3pm. Everyone accepted, and I updated the prep doc link in the invite.'
        : 'You have 3 meetings and 2 things due: the board deck (noon) and Dana’s contract. I drafted notes for the 10am.',
    }),
  },
  {
    id: 'quill', name: 'Quill', shape: 'pill', color: 'magenta', job: 'Writing',
    suggestions: ['Write a launch post for our new plan', 'Turn my notes into a blog draft'],
    reply: (q) => ({
      steps: ['Read your notes and past posts', 'Wrote a first draft', 'Matched your tone'],
      text: `Draft’s ready for “${clip(q)}”. It’s 320 words, in your usual voice, saved in Google Docs. Want a shorter version for social?`,
    }),
  },
];

const PINNED = 3; // the first Bots show as big tiles at the top of the list, like the app

const START: Record<string, Msg[]> = {
  scout: [
    { id: 1, from: 'me', text: 'Find fintech startups in Berlin that raised a Series A this year and add them to my sheet.' },
    { id: 2, from: 'bot', text: 'Done! I found **24 companies** and added them with founders, round size and a contact email. Want me to draft intro emails?', steps: ['Searched 3 funding databases', 'Checked 41 company websites', 'Added rows to “Leads 2026”'], done: 3 },
  ],
  inbox: [{ id: 1, from: 'bot', text: 'Morning! I archived 31 newsletters and drafted 6 replies for you to check.' }],
  ledger: [{ id: 1, from: 'bot', text: 'Invoices are reconciled for October. Everything matches.' }],
  pixel: [],
  atlas: [{ id: 1, from: 'bot', text: 'Good morning! Your day is planned. Two things need you before noon.' }],
  quill: [{ id: 1, from: 'bot', text: 'Your newsletter draft is ready for review.' }],
};

const clip = (s: string) => (s.length > 48 ? `${s.slice(0, 46).trim()}…` : s);
const bold = (t: string) => t.split(/\*\*(.+?)\*\*/g).map((p, i) => (i % 2 ? <b key={i}>{p}</b> : p));

export function AppDemo() {
  const [active, setActive] = useState('scout');
  const [chats, setChats] = useState(START);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  const nextId = useRef(100);
  const bot = BOTS.find((b) => b.id === active)!;
  const msgs = chats[active] ?? [];

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [msgs.length, msgs[msgs.length - 1]?.done, msgs[msgs.length - 1]?.text]);

  const patch = (botId: string, id: number, p: Partial<Msg>) =>
    setChats((c) => ({ ...c, [botId]: c[botId].map((m) => (m.id === id ? { ...m, ...p } : m)) }));

  const send = (text: string) => {
    const q = text.trim();
    if (!q || busy[active]) return;
    const b = bot;
    const { steps, text: answer } = b.reply(q);
    const meId = nextId.current++;
    const botId = nextId.current++;
    setDraft('');
    setBusy((x) => ({ ...x, [b.id]: true }));
    setChats((c) => ({ ...c, [b.id]: [...(c[b.id] ?? []), { id: meId, from: 'me', text: q }, { id: botId, from: 'bot', text: '', steps, done: 0 }] }));
    steps.forEach((_, i) => setTimeout(() => patch(b.id, botId, { done: i + 1 }), 900 * (i + 1)));
    // Type the answer out word by word.
    const words = answer.split(' ');
    const start = 900 * steps.length + 400;
    words.forEach((_, i) => setTimeout(() => patch(b.id, botId, { text: words.slice(0, i + 1).join(' ') }), start + i * 45));
    setTimeout(() => setBusy((x) => ({ ...x, [b.id]: false })), start + words.length * 45);
  };

  const last = (id: string) => {
    if (busy[id]) return 'Working…';
    const m = [...(chats[id] ?? [])].reverse().find((x) => x.from === 'bot' && x.text);
    return m ? m.text.replace(/\*\*/g, '') : 'Say hi';
  };
  const shown = BOTS.filter((b) => !query || b.name.toLowerCase().includes(query.toLowerCase()) || b.job.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="lp-demo">
      <div className="lp-demo__bar">
        <span className="lp-demo__lights"><i /><i /><i /></span>
        <span className="lp-demo__hint">Interactive demo · try sending a message</span>
      </div>
      <div className="lp-demo__body">
        <aside className="lp-demo__side">
          <label className="lp-demo__search">
            <Search size={15} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search Bots" aria-label="Search Bots" />
          </label>
          {!query && (
            <div className="lp-tiles">
              {BOTS.slice(0, PINNED).map((b) => (
                <button key={b.id} type="button" className={`lp-tile${b.id === active ? ' is-on' : ''}`} onClick={() => setActive(b.id)}>
                  <span className="lp-pbot__av">
                    <BotAvatar shape={b.shape} color={b.color} size={52} mood={busy[b.id] ? 'working' : 'idle'} />
                    {busy[b.id] && <span className="lp-dot" />}
                  </span>
                  <small>{b.name}</small>
                </button>
              ))}
            </div>
          )}
          {(query ? shown : shown.slice(PINNED)).map((b) => (
            <button key={b.id} type="button" className={`lp-pbot${b.id === active ? ' is-on' : ''}`} onClick={() => setActive(b.id)}>
              <span className="lp-pbot__av">
                <BotAvatar shape={b.shape} color={b.color} size={34} mood={busy[b.id] ? 'working' : 'idle'} />
                {busy[b.id] && <span className="lp-dot" />}
              </span>
              <span className="lp-pbot__text"><b>{b.name}</b><small>{last(b.id)}</small></span>
            </button>
          ))}
        </aside>
        <section className="lp-demo__chat">
          <header className="lp-demo__head">
            <BotAvatar shape={bot.shape} color={bot.color} size={28} />
            <b>{bot.name}</b>
            <span>{bot.job}</span>
          </header>
          <div className="lp-demo__msgs" ref={scroller}>
            {msgs.length === 0 && (
              <div className="lp-demo__empty">
                <BotAvatar shape={bot.shape} color={bot.color} size={72} mood="happy" />
                <p>Hi, I’m {bot.name}. What should I work on?</p>
              </div>
            )}
            {msgs.map((m) =>
              m.from === 'me' ? (
                <div key={m.id} className="lp-msg lp-msg--me">{m.text}</div>
              ) : (
                <div key={m.id} className="lp-botturn">
                  {m.steps && (
                    <div className="lp-steps">
                      {m.steps.map((s, i) => {
                        const done = (m.done ?? 0) > i;
                        const now = (m.done ?? 0) === i;
                        if (!done && !now) return null;
                        return (
                          <span key={s} className={done ? 'is-done' : 'is-now'}>
                            {done ? <Check size={14} /> : <Loader2 size={14} className="lp-spin" />} {s}
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {m.text && (
                    <div className="lp-msg lp-msg--bot">
                      <BotAvatar shape={bot.shape} color={bot.color} size={24} mood="happy" />
                      <span>{bold(m.text)}</span>
                    </div>
                  )}
                </div>
              ),
            )}
          </div>
          <div className="lp-demo__suggest">
            {bot.suggestions.map((s) => (
              <button key={s} type="button" onClick={() => send(s)} disabled={busy[active]}>{s}</button>
            ))}
          </div>
          <form className="lp-composer" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={`Message ${bot.name}…`} aria-label={`Message ${bot.name}`} />
            <button type="submit" className="lp-send" disabled={!draft.trim() || busy[active]} aria-label="Send"><ArrowUp size={18} /></button>
          </form>
        </section>
      </div>
    </div>
  );
}
