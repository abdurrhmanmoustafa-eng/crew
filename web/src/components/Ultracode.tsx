import { useEffect, useState } from 'react';
import { Code2, FolderOpen, Square, Zap } from 'lucide-react';
import type { Bot } from '@shared/types';
import { displayName } from '../store';
import { Popover } from './ComposerTools';

// Ultracode: the Bot codes on its own for hours in its own folder on this PC (see server agent/ultracode.ts).

async function call(method: string, path: string, body?: unknown) {
  const r = await fetch(`/api${path}`, { method, credentials: 'include', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? 'Something went wrong');
  return d;
}
export const startUltracode = (botId: string, hours: number) => call('POST', `/bots/${botId}/ultracode`, { hours });
export const stopUltracode = (botId: string) => call('DELETE', `/bots/${botId}/ultracode`);
export const openBotFolder = (botId: string) => call('POST', `/bots/${botId}/open-folder`);

/** Re-render every 30 s while Ultracode runs, so the time left stays current. */
function useNow(active: boolean) {
  const [t, setT] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const i = setInterval(() => setT(Date.now()), 30_000);
    return () => clearInterval(i);
  }, [active]);
  return t;
}

export const ultraOn = (bot: Bot) => (bot.ultracodeUntil ?? 0) > Date.now();

function left(ms: number) {
  const m = Math.max(1, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m left` : `${m}m left`;
}

const HOURS = [1, 2, 4, 8, 12];

/** The "Ultracode" button in the row under the message box. */
export function UltracodeButton({ bot, open, onToggle, onClose, onError }: { bot: Bot; open: boolean; onToggle: () => void; onClose: () => void; onError: (e: string) => void }) {
  const [hours, setHours] = useState(2);
  const [busy, setBusy] = useState(false);
  const on = ultraOn(bot);
  useNow(on);
  const start = async () => {
    setBusy(true);
    try { await startUltracode(bot.id, hours); onClose(); } catch (e) { onError((e as Error).message); } finally { setBusy(false); }
  };
  const stop = async () => {
    setBusy(true);
    try { await stopUltracode(bot.id); onClose(); } catch (e) { onError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <>
      <button type="button" className={`ctools__btn ctools__btn--ultra${open ? ' is-on' : ''}${on ? ' is-active' : ''}`} onClick={onToggle} aria-expanded={open}>
        <Code2 size={16} /> Ultracode{on && <span className="ctools__live" aria-label="running" />}
      </button>
      {open && (
        <Popover onClose={onClose} className="pop--ultra">
          <div className="ultra-pop">
            <div className="ultra-pop__head"><Zap size={16} /> <b>Ultracode</b></div>
            {on ? (
              <>
                <p>{displayName(bot)} is coding on its own · <b>{left(bot.ultracodeUntil - Date.now())}</b>.</p>
                <p className="ultra-pop__small">You can still message it to steer. It stops when the project is done, the time runs out, or you stop it.</p>
                <div className="ultra-pop__actions">
                  <button type="button" className="pop__foot-btn" onClick={() => openBotFolder(bot.id).catch((e) => onError(e.message))}><FolderOpen size={14} /> Open folder</button>
                  <button type="button" className="pop__foot-btn ultra-pop__stop" onClick={stop} disabled={busy}><Square size={12} fill="currentColor" /> Stop</button>
                </div>
              </>
            ) : (
              <>
                <p>{displayName(bot)} builds your project on its own for up to hours: plans it, writes the code, runs and tests it, fixes what breaks, and keeps improving until it's done.</p>
                <ul className="ultra-pop__list">
                  <li>Uses your strongest model (Max)</li>
                  <li>Works in its own folder on this PC</li>
                  <li><b>Runs commands without asking.</b> Risky ones (system changes, deleting folders, publishing) still ask first.</li>
                  <li>You can message it or stop it any time</li>
                </ul>
                <div className="ultra-pop__label">Run for up to</div>
                <div className="ultra-pop__hours" role="radiogroup" aria-label="How long">
                  {HOURS.map((h) => (
                    <button key={h} type="button" role="radio" aria-checked={hours === h} className={hours === h ? 'is-on' : ''} onClick={() => setHours(h)}>{h}h</button>
                  ))}
                </div>
                <button type="button" className="pop__foot-btn pop__foot-btn--wide ultra-pop__start" onClick={start} disabled={busy}>
                  <Zap size={14} /> {busy ? 'Starting…' : 'Start Ultracode'}
                </button>
                <p className="ultra-pop__small">Then tell {displayName(bot)} what to build. It uses a lot of AI while it runs.</p>
              </>
            )}
          </div>
        </Popover>
      )}
    </>
  );
}

/** The bar above the message box while Ultracode runs. */
export function UltracodeBar({ bot, onError }: { bot: Bot; onError: (e: string) => void }) {
  const on = ultraOn(bot);
  useNow(on);
  if (!on) return null;
  return (
    <div className="ultra-bar" role="status">
      <span className="ultra-bar__dot" />
      <Zap size={14} />
      <b>Ultracode</b>
      <span className="ultra-bar__left">{left(bot.ultracodeUntil - Date.now())}</span>
      <span className="ultra-bar__grow" />
      <button type="button" onClick={() => openBotFolder(bot.id).catch((e) => onError(e.message))}><FolderOpen size={13} /> Open folder</button>
      <button type="button" className="ultra-bar__stop" onClick={() => stopUltracode(bot.id).catch((e) => onError(e.message))}><Square size={11} fill="currentColor" /> Stop</button>
    </div>
  );
}
