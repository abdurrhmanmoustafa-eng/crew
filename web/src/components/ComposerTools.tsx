import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AudioLines, Box, Bug, CalendarDays, Check, CircleHelp, Code2, FileText, FolderKanban, Globe, Image as ImageIcon, Keyboard, Lightbulb,
  Mail, MessageSquareText, NotebookPen, Phone, Plus, Presentation, Search, Sheet, Video,
} from 'lucide-react';
import type { Bot, Skill, Toolkit } from '@shared/types';
import { api, openPopup } from '../lib/api';
import { configApi } from '../lib/configApi';
import { useConfigUI } from '../configStore';
import { displayName, useStore } from '../store';
import { startCall } from '../voice/call';
import { ToolkitLogo } from './ToolkitLogo';
import { Modal } from './modals/Modal';
import { UltracodeButton } from './Ultracode';

/** A small popover anchored by its parent (position: relative). Closes on outside click or Escape. */
export function Popover({ onClose, children, placement = 'above', align = 'left', className }: { onClose: () => void; children: ReactNode; placement?: 'above' | 'below'; align?: 'left' | 'right'; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    const t = setTimeout(() => document.addEventListener('mousedown', down));
    document.addEventListener('keydown', key, true);
    return () => { clearTimeout(t); document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key, true); };
  }, [onClose]);
  return <div ref={ref} className={`pop is-${placement} is-${align} ${className ?? ''}`} role="menu">{children}</div>;
}

function PopItem({ icon, label, sub, onClick }: { icon: ReactNode; label: string; sub?: string; onClick: () => void }) {
  return (
    <button type="button" role="menuitem" className="pop-item" onClick={onClick}>
      <span className="pop-item__icon">{icon}</span>
      <span className="pop-item__text"><span>{label}</span>{sub && <small>{sub}</small>}</span>
    </button>
  );
}

type Open = null | 'create' | 'skills' | 'meetings' | 'apps' | 'ultra' | 'help';

/** The row under the message box: Create, Skills, Meetings, Apps and Help. */
export function ComposerTools({ bot, insert, onError }: { bot: Bot; insert: (t: string, replace?: boolean) => void; onError: (e: string) => void }) {
  const [open, setOpen] = useState<Open>(null);
  const [report, setReport] = useState<null | 'bug' | 'feedback'>(null);
  const [keys, setKeys] = useState(false);
  const close = () => setOpen(null);
  const toggle = (o: Open) => setOpen((cur) => (cur === o ? null : o));
  const name = displayName(bot);

  // Starter prompts: picking one fills the message box so you can finish the sentence.
  const create = (t: string) => { close(); insert(t, true); };

  return (
    <div className="ctools">
      <span className="ctools__anchor">
        <button type="button" className={`ctools__btn${open === 'create' ? ' is-on' : ''}`} onClick={() => toggle('create')} aria-expanded={open === 'create'}>
          <Plus size={17} /> Create
        </button>
        {open === 'create' && (
          <Popover onClose={close}>
            <div className="pop__label">Create with {name}</div>
            <PopItem icon={<ImageIcon size={16} />} label="Image" sub="A picture, logo or illustration" onClick={() => create('Create an image of ')} />
            <PopItem icon={<Presentation size={16} />} label="Slides" sub="A presentation deck" onClick={() => create('Make a slide deck about ')} />
            <PopItem icon={<FolderKanban size={16} />} label="Project" sub="A plan with tasks and dates" onClick={() => create('Set up a project plan for ')} />
            <PopItem icon={<FileText size={16} />} label="Document" sub="A doc, report or proposal" onClick={() => create('Write a document about ')} />
            <PopItem icon={<Sheet size={16} />} label="Spreadsheet" sub="A sheet with data or a budget" onClick={() => create('Build a spreadsheet that ')} />
            <PopItem icon={<Globe size={16} />} label="Website" sub="A simple web page" onClick={() => create('Build a simple website for ')} />
            <PopItem icon={<Mail size={16} />} label="Email" sub="A draft ready to send" onClick={() => create('Draft an email to ')} />
            <PopItem icon={<Video size={16} />} label="Video script" sub="A script or storyboard" onClick={() => create('Write a video script about ')} />
            <PopItem icon={<Code2 size={16} />} label="Code" sub="A script or small tool" onClick={() => create('Write code that ')} />
          </Popover>
        )}
      </span>
      <span className="ctools__sep" />
      <span className="ctools__anchor">
        <button type="button" className={`ctools__btn${open === 'skills' ? ' is-on' : ''}`} onClick={() => toggle('skills')} aria-expanded={open === 'skills'}>
          <Box size={16} /> Skills
        </button>
        {open === 'skills' && <SkillsPop bot={bot} onClose={close} insert={insert} />}
      </span>
      <span className="ctools__anchor">
        <button type="button" className={`ctools__btn${open === 'meetings' ? ' is-on' : ''}`} onClick={() => toggle('meetings')} aria-expanded={open === 'meetings'}>
          <AudioLines size={16} /> Meetings
        </button>
        {open === 'meetings' && (
          <Popover onClose={close}>
            <div className="pop__label">Meetings</div>
            <PopItem icon={<Phone size={16} />} label={`Call ${name}`} sub="Talk it through by voice, right now" onClick={() => { close(); void startCall(bot.id); }} />
            <PopItem icon={<CalendarDays size={16} />} label="My upcoming meetings" sub="What’s on your calendar" onClick={() => create('What meetings do I have coming up? Check my calendar and tell me what to prepare for each.')} />
            <PopItem icon={<NotebookPen size={16} />} label="Prep for a meeting" sub="Background, agenda and questions" onClick={() => create('Help me prepare for my meeting with ')} />
            <PopItem icon={<MessageSquareText size={16} />} label="Summarize a meeting" sub="Paste notes or attach a recording transcript" onClick={() => create('Summarize this meeting and list the action items:\n\n')} />
          </Popover>
        )}
      </span>
      <span className="ctools__anchor">
        <UltracodeButton bot={bot} open={open === 'ultra'} onToggle={() => toggle('ultra')} onClose={close} onError={onError} />
      </span>
      <span className="ctools__anchor">
        <AppsButton open={open === 'apps'} onToggle={() => toggle('apps')} onClose={close} onError={onError} />
      </span>
      <span className="ctools__grow" />
      <span className="ctools__anchor">
        <button type="button" className={`ctools__btn${open === 'help' ? ' is-on' : ''}`} onClick={() => toggle('help')} aria-expanded={open === 'help'}>
          <CircleHelp size={16} /> Help
        </button>
        {open === 'help' && (
          <Popover onClose={close} align="right">
            <div className="pop__label">Help</div>
            <PopItem icon={<Bug size={16} />} label="Report an issue or bug" sub="Something isn’t working" onClick={() => { close(); setReport('bug'); }} />
            <PopItem icon={<Lightbulb size={16} />} label="Send feedback" sub="Ideas and requests" onClick={() => { close(); setReport('feedback'); }} />
            <PopItem icon={<Keyboard size={16} />} label="Keyboard shortcuts" onClick={() => { close(); setKeys(true); }} />
            <PopItem icon={<CircleHelp size={16} />} label="FAQs and guides" sub="Opens in your browser" onClick={() => { close(); window.open('/welcome#faq', '_blank'); }} />
          </Popover>
        )}
      </span>
      {report && <ReportModal kind={report} bot={bot} onClose={() => setReport(null)} />}
      {keys && <ShortcutsModal onClose={() => setKeys(false)} />}
    </div>
  );
}

/** Every skill this Bot has. Picking one asks the Bot to use it. */
function SkillsPop({ bot, onClose, insert }: { bot: Bot; onClose: () => void; insert: (t: string, replace?: boolean) => void }) {
  const [skills, setSkills] = useState<Skill[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { configApi.settings(bot.id).then((d) => setSkills(d.skills)).catch((e) => setError(e.message)); }, [bot.id]);
  const manage = () => { onClose(); useConfigUI.getState().openBotSettings(bot.id, 'skills'); };
  return (
    <Popover onClose={onClose} className="pop--list">
      <div className="pop__label">{displayName(bot)}’s skills</div>
      <div className="pop__scroll">
        {error ? <div className="pop__empty">{error}</div> : !skills ? <div className="pop__empty">Loading…</div> : skills.length === 0 ? (
          <div className="pop__empty">No skills yet. A skill is a saved way of doing something, like “Prep for a sales call”.</div>
        ) : (
          skills.map((s) => (
            <PopItem key={s.id} icon={<Box size={16} />} label={s.name} sub={s.description || undefined} onClick={() => { onClose(); insert(`Use your “${s.name}” skill: `, true); }} />
          ))
        )}
      </div>
      <div className="pop__foot">
        <button type="button" className="pop__foot-btn" onClick={manage}><Plus size={14} /> New skill</button>
        <button type="button" className="pop__foot-link" onClick={manage}>Manage skills</button>
      </div>
    </Popover>
  );
}

/** Shown on the Apps button when fewer than three apps are connected (bundled logos). */
const POPULAR: Pick<Toolkit, 'slug' | 'name' | 'logo'>[] = [
  { slug: 'gmail', name: 'Gmail' },
  { slug: 'slack', name: 'Slack' },
  { slug: 'notion', name: 'Notion' },
];

/** "Apps" with app logos, opening a searchable list with a + to connect each one. */
function AppsButton({ open, onToggle, onClose, onError }: { open: boolean; onToggle: () => void; onClose: () => void; onError: (e: string) => void }) {
  const setModal = useStore((s) => s.setModal);
  const [apps, setApps] = useState<Toolkit[] | null>(null);
  const [connected, setConnected] = useState<Toolkit[]>([]);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = (q = search) =>
    api.apps(q).then((r) => {
      const list = r.apps.map((a) => ({ ...a, connected: a.connected || r.connected.includes(a.slug) }));
      setApps(list);
      if (!q) {
        const fromList = list.filter((a) => a.connected);
        const extra = r.connected.filter((s) => !fromList.some((a) => a.slug === s)).map((s) => ({ slug: s, name: s, categories: [], managedAuth: false, noAuth: false, connected: true }) as Toolkit);
        setConnected([...fromList, ...extra]);
      }
    }).catch(() => setApps([]));

  // Connected logos for the button, and a refresh when you come back from a sign-in popup.
  useEffect(() => {
    void load('');
    const focus = () => void load('');
    window.addEventListener('focus', focus);
    return () => window.removeEventListener('focus', focus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => void load(search), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, open]);

  const connect = async (a: Toolkit) => {
    setBusy(a.slug);
    const popup = openPopup('about:blank');
    try {
      const { redirectUrl } = await api.connect(a.slug);
      if (popup) popup.location.href = redirectUrl; else window.open(redirectUrl, '_blank');
    } catch (e) {
      popup?.close();
      onError((e as Error).message || `Couldn’t connect ${a.name}`);
    } finally {
      setBusy(null);
    }
  };

  const shown = (apps ?? []).slice().sort((a, b) => Number(b.connected) - Number(a.connected)).slice(0, 60);
  // Three logos on the button: your connected apps first, topped up with popular ones.
  const logos = [...connected, ...POPULAR.filter((p) => !connected.some((c) => c.slug === p.slug))].slice(0, 3);
  return (
    <>
      <button type="button" className={`ctools__btn${open ? ' is-on' : ''}`} onClick={onToggle} aria-expanded={open}>
        <span className="ctools__logos">
          {logos.map((a) => <ToolkitLogo key={a.slug} name={a.name} slug={a.slug} logo={a.logo} size={20} radius={6} />)}
        </span>
        Apps
      </button>
      {open && (
        <Popover onClose={onClose} className="pop--list pop--apps">
          <label className="pop__search">
            <Search size={14} />
            <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search apps" aria-label="Search apps" />
          </label>
          <div className="pop__scroll">
            {!apps ? <div className="pop__empty">Loading…</div> : shown.length === 0 ? <div className="pop__empty">No apps match “{search}”.</div> : (
              shown.map((a) => (
                <div key={a.slug} className="pop-app">
                  <ToolkitLogo name={a.name} slug={a.slug} logo={a.logo} size={26} radius={7} />
                  <span className="pop-app__name">{a.name}</span>
                  {a.connected ? (
                    <span className="pop-app__on" title="Connected"><Check size={14} /></span>
                  ) : (
                    <button type="button" className="pop-app__add" onClick={() => connect(a)} disabled={busy === a.slug} aria-label={`Connect ${a.name}`} title={`Connect ${a.name}`}>
                      <Plus size={15} />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
          <div className="pop__foot">
            <button type="button" className="pop__foot-btn pop__foot-btn--wide" onClick={() => { onClose(); setModal('apps'); }}>Connect an app</button>
          </div>
        </Popover>
      )}
    </>
  );
}

function ReportModal({ kind, bot, onClose }: { kind: 'bug' | 'feedback'; bot: Bot; onClose: () => void }) {
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setState('busy'); setError(null);
    try {
      await api.feedback(kind, text, { botId: bot.id, page: location.pathname, userAgent: navigator.userAgent, at: new Date().toISOString() });
      setState('sent');
    } catch (e) {
      setError((e as Error).message); setState('idle');
    }
  };
  return (
    <Modal onClose={onClose} label={kind === 'bug' ? 'Report an issue' : 'Send feedback'} className="report-modal">
      {state === 'sent' ? (
        <div className="report-modal__done">
          <Check size={28} />
          <b>Thanks! We got it.</b>
          <p>{kind === 'bug' ? 'We’ll look into it as soon as we can.' : 'We read every idea.'}</p>
          <button type="button" className="btn btn--primary" onClick={onClose}>Done</button>
        </div>
      ) : (
        <>
          <h2 className="report-modal__title">{kind === 'bug' ? 'Report an issue or bug' : 'Send feedback'}</h2>
          <p className="report-modal__sub">{kind === 'bug' ? 'What went wrong? Steps to make it happen again help a lot.' : 'What would make Crew better for you?'}</p>
          <textarea autoFocus className="text-input report-modal__text" value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'bug' ? 'I clicked… and expected… but instead…' : 'It would be great if…'} rows={6} />
          {error && <div className="report-modal__error">{error}</div>}
          <div className="report-modal__actions">
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={submit} disabled={!text.trim() || state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Send'}</button>
          </div>
        </>
      )}
    </Modal>
  );
}

function ShortcutsModal({ onClose }: { onClose: () => void }) {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
  const rows: [string, string][] = [
    ['Send message', 'Enter'],
    ['New line', 'Shift + Enter'],
    ['Focus the message box', `${mod} + I`],
    ['Show or hide the sidebar', `${mod} + B`],
    ['Show or hide details', `${mod} + Shift + ,`],
    ['Close a menu or window', 'Esc'],
  ];
  return (
    <Modal onClose={onClose} label="Keyboard shortcuts" className="report-modal">
      <h2 className="report-modal__title">Keyboard shortcuts</h2>
      <div className="keys">
        {rows.map(([a, k]) => <div key={a} className="keys__row"><span>{a}</span><kbd>{k}</kbd></div>)}
      </div>
      <div className="report-modal__actions"><button type="button" className="btn btn--primary" onClick={onClose}>Done</button></div>
    </Modal>
  );
}
