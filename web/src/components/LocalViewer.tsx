import { useCallback, useEffect, useRef, useState } from 'react';
import type { Bot } from '@shared/types';
import { BotAvatarFor } from '../avatar/BotAvatar';
import { botVars } from '../lib/colors';
import { Icon } from './Icon';

const W = 1280;
const H = 800;

type Mode = 'watch' | 'control';

async function post(path: string, body?: unknown) {
  const res = await fetch(path, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `Request failed (${res.status})`);
  return res.json().catch(() => ({}));
}

/** Special keys forwarded as key presses in control mode (everything printable is typed as text). */
const SPECIAL: Record<string, string> = {
  Enter: 'Return', Backspace: 'BackSpace', Tab: 'Tab', Escape: 'Escape', Delete: 'Delete', ArrowUp: 'Up', ArrowDown: 'Down',
  ArrowLeft: 'Left', ArrowRight: 'Right', PageUp: 'Page_Up', PageDown: 'Page_Down', Home: 'Home', End: 'End',
};

/** Live view of a Bot's local browser (on this PC), with an address bar and take-over. */
export function LocalViewer({ bot, onClose }: { bot: Bot; onClose: () => void }) {
  const [frame, setFrame] = useState<string | null>(null);
  const [open, setOpen] = useState<boolean | null>(null);
  const [mode, setMode] = useState<Mode>('watch');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const typed = useRef('');
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Poll frames (about 3 per second while open).
  useEffect(() => {
    let alive = true;
    let last: string | null = null;
    const tick = async () => {
      try {
        const res = await fetch(`/api/bots/${bot.id}/screenshot`, { credentials: 'include', cache: 'no-store' });
        if (!alive) return;
        if (res.status === 204) {
          setOpen(false);
        } else if (res.ok) {
          const blob = await res.blob();
          if (!alive) return;
          const next = URL.createObjectURL(blob);
          setFrame(next);
          setOpen(true);
          if (last) URL.revokeObjectURL(last);
          last = next;
        }
      } catch {
        /* keep trying */
      }
      if (alive) setTimeout(tick, 330);
    };
    tick();
    return () => {
      alive = false;
      if (last) URL.revokeObjectURL(last);
    };
  }, [bot.id]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mode === 'watch') { e.preventDefault(); onClose(); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [mode, onClose]);

  const send = useCallback(
    (ev: Record<string, unknown>) => post(`/api/bots/${bot.id}/input`, ev).catch((e) => setError((e as Error).message)),
    [bot.id],
  );

  const go = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post(`/api/bots/${bot.id}/browser`, url.trim() ? { url: url.trim() } : {});
      setOpen(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Map a pointer position on the scaled image to the browser's 1280x800 space.
  const toPage = (e: React.MouseEvent | React.WheelEvent) => {
    const r = imgRef.current!.getBoundingClientRect();
    return { x: Math.round(((e.clientX - r.left) / r.width) * W), y: Math.round(((e.clientY - r.top) / r.height) * H) };
  };

  const flushTyped = () => {
    if (!typed.current) return;
    const text = typed.current;
    typed.current = '';
    void send({ type: 'type', text });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (mode !== 'control') return;
    e.preventDefault();
    const mod = e.ctrlKey || e.metaKey || e.altKey;
    if (!mod && e.key.length === 1) {
      typed.current += e.key;
      if (flushTimer.current) clearTimeout(flushTimer.current);
      flushTimer.current = setTimeout(flushTyped, 120);
      return;
    }
    flushTyped();
    const base = SPECIAL[e.key] ?? (e.key.length === 1 ? e.key.toLowerCase() : null);
    if (!base) return;
    const combo = [e.ctrlKey || e.metaKey ? 'ctrl' : '', e.altKey ? 'alt' : '', e.shiftKey && e.key.length !== 1 ? 'shift' : '', base].filter(Boolean).join('+');
    void send({ type: 'key', keys: combo });
  };

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={`${bot.name}'s browser`} style={botVars(bot.avatarColor)}>
      <div className="viewer__scrim" onClick={mode === 'watch' ? onClose : undefined} />
      <div className="viewer__top">
        <div className="viewer__title">
          <BotAvatarFor bot={bot} size={24} mood={open ? 'working' : 'idle'} />
          <span>{bot.name}'s browser</span>
          <span className="viewer__status">{open ? 'On this PC' : open === false ? 'Closed' : 'Connecting…'}</span>
        </div>
        <form className="local-viewer__url" onSubmit={go}>
          <Icon name="search" size={14} opacity={0.6} />
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Go to a website" aria-label="Address" />
        </form>
        <button type="button" className="viewer__close" onClick={onClose} aria-label="Close browser view"><Icon name="close" color="#FFFFFF" /></button>
      </div>

      <div className="viewer__stage">
        {open && frame ? (
          <div
            ref={stageRef}
            className={`local-viewer__screen${mode === 'control' ? ' is-control' : ''}`}
            tabIndex={0}
            onKeyDown={onKeyDown}
          >
            <img
              ref={imgRef}
              src={frame}
              alt={`${bot.name}'s browser`}
              draggable={false}
              onClick={(e) => {
                if (mode !== 'control') return;
                stageRef.current?.focus();
                void send({ type: 'click', ...toPage(e), double: e.detail === 2 });
              }}
              onContextMenu={(e) => {
                if (mode !== 'control') return;
                e.preventDefault();
                void send({ type: 'click', ...toPage(e), button: 'right' });
              }}
              onWheel={(e) => {
                if (mode !== 'control') return;
                void send({ type: 'scroll', ...toPage(e), direction: e.deltaY > 0 ? 'down' : 'up', amount: Math.min(5, Math.max(1, Math.round(Math.abs(e.deltaY) / 100))) });
              }}
            />
          </div>
        ) : (
          <div className="viewer__overlay viewer__overlay--asleep">
            <span className="viewer__sleep-face"><i /><i /></span>
            <span>{open === null ? 'Connecting…' : `${bot.name}'s browser isn't open.`}</span>
            {open === false && (
              <button type="button" className="btn btn--light" disabled={busy} onClick={() => go()}>
                {busy ? 'Opening…' : 'Open browser'}
              </button>
            )}
          </div>
        )}
        {error && <div className="local-viewer__error">{error}</div>}
      </div>

      {open && (
        <div className={`viewer__bar${mode === 'control' ? ' is-control' : ''}`}>
          {mode === 'watch' ? (
            <>
              <span className="viewer__bar-text"><b>Watching</b> · Take control to click, scroll and type</span>
              <button type="button" className="btn btn--light" onClick={() => { setMode('control'); setTimeout(() => stageRef.current?.focus(), 0); }}>Take control</button>
            </>
          ) : (
            <>
              <span className="viewer__bar-text"><span className="viewer__live-dot" /> <b>You're in control</b></span>
              <button type="button" className="btn btn--light" onClick={() => { flushTyped(); setMode('watch'); }}>I'm done</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
