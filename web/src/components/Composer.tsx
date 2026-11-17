import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, AudioLines, ChevronDown, Mic, Paperclip, Square, X } from 'lucide-react';
import type { Bot } from '@shared/types';
import { api } from '../lib/api';
import { configApi } from '../lib/configApi';
import { displayName } from '../store';
import { endCall, isCallActive, useVoice } from '../voice/call';
import { useDictation } from '../voice/dictation';
import { ComposerTools, Popover } from './ComposerTools';

const MAX_H = 220;
const drafts = new Map<string, string>();

type Attachment = { name: string; mime: string; data: string; size: number };
const MAX_FILES = 6;
const MAX_BYTES = 8 * 1024 * 1024;

/** Model settings for a Bot. Auto lets Crew pick per message. */
export const MODEL_MODES = [
  { id: 'auto', name: 'Auto', model: 'Picks the right model for each message', note: 'Recommended' },
  { id: 'efficient', name: 'Efficient', model: 'Claude Haiku 5.5', note: 'Fast and light, for quick everyday tasks' },
  { id: 'power', name: 'Power', model: 'Claude Sonnet 5.5', note: 'Strong all-rounder for research and real work' },
  { id: 'max', name: 'Max', model: 'Claude Opus 5.5', note: 'Most capable, for the hardest jobs' },
] as const;
export type ModelModeId = (typeof MODEL_MODES)[number]['id'];

const readFile = (f: File) =>
  new Promise<Attachment>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ name: f.name, mime: f.type || 'application/octet-stream', data: String(r.result).split(',')[1] ?? '', size: f.size });
    r.onerror = () => reject(new Error(`Couldn’t read ${f.name}`));
    r.readAsDataURL(f);
  });

export function Composer({ bot, running }: { bot: Bot; running: boolean }) {
  const [text, setText] = useState(() => drafts.get(bot.id) ?? '');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modelOpen, setModelOpen] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Per-bot drafts.
  useEffect(() => { setText(drafts.get(bot.id) ?? ''); setFiles([]); setError(null); ref.current?.focus(); }, [bot.id]);
  useEffect(() => { drafts.set(bot.id, text); }, [bot.id, text]);

  // Auto-grow.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${Math.min(el.scrollHeight, MAX_H)}px`;
    el.style.overflowY = el.scrollHeight > MAX_H ? 'auto' : 'hidden';
  }, [text]);

  // ⌘I focuses the prompt.
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'i') { e.preventDefault(); ref.current?.focus(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const addFiles = async (list: FileList | File[]) => {
    const picked = Array.from(list);
    if (!picked.length) return;
    if (files.length + picked.length > MAX_FILES) return setError(`You can attach up to ${MAX_FILES} files at a time.`);
    if ([...files, ...picked].reduce((n, f) => n + f.size, 0) > MAX_BYTES) return setError('Files are too large (8 MB max per message).');
    try {
      const read = await Promise.all(picked.map(readFile));
      setFiles((cur) => [...cur, ...read]);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
    ref.current?.focus();
  };

  const send = async () => {
    const t = text.trim();
    if ((!t && !files.length) || sending) return;
    setSending(true); setError(null);
    try {
      await api.send(bot.id, t, files.map(({ name, mime, data }) => ({ name, mime, data })));
      setText('');
      setFiles([]);
      drafts.delete(bot.id);
    } catch (e) {
      setError((e as Error).message || 'Message failed to send');
    } finally {
      setSending(false);
      ref.current?.focus();
    }
  };

  const stop = () => api.interrupt(bot.id).catch((e) => setError(e.message));

  /** Put text at the cursor (dictation, Create starters, skills). */
  const insertText = (t: string, replace = false) => {
    const el = ref.current;
    setText((cur) => {
      if (replace || !cur.trim()) {
        requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(t.length, t.length); } });
        return t;
      }
      const start = el && document.activeElement === el ? el.selectionStart : cur.length;
      const end = el && document.activeElement === el ? el.selectionEnd : cur.length;
      const before = cur.slice(0, start);
      const after = cur.slice(end);
      const pre = before && !/\s$/.test(before) ? ' ' : '';
      const post = after && !/^\s/.test(after) ? ' ' : '';
      requestAnimationFrame(() => { if (el) { const pos = before.length + pre.length + t.length; el.focus(); el.setSelectionRange(pos, pos); } });
      return before + pre + t + post + after;
    });
  };
  const dictation = useDictation((t) => insertText(t), setError, bot.voiceLanguage);
  const inCall = useVoice((s) => isCallActive(s) && s.botId === bot.id);

  const mode = MODEL_MODES.find((m) => m.id === (bot.modelMode ?? 'auto')) ?? MODEL_MODES[0];
  const setMode = (id: ModelModeId) => {
    setModelOpen(false);
    configApi.updateBot(bot.id, { modelMode: id }).catch((e) => setError(e.message));
  };

  const hasContent = text.trim().length > 0 || files.length > 0;
  const recording = dictation.state === 'recording';

  return (
    <div className="composer-area">
      {error && <div className="composer__error">{error} <button type="button" className="link-btn" onClick={() => setError(null)}>Dismiss</button></div>}
      <div
        className="composer2"
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
        onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void addFiles(e.dataTransfer.files); } }}
      >
        {files.length > 0 && (
          <div className="composer2__files">
            {files.map((f, i) => (
              <span key={`${f.name}-${i}`} className="composer2__file" title={f.name}>
                {f.mime.startsWith('image/') ? <img src={`data:${f.mime};base64,${f.data}`} alt="" /> : <span className="composer2__file-ext">{(f.name.split('.').pop() ?? 'file').slice(0, 4)}</span>}
                <span className="composer2__file-name">{f.name}</span>
                <button type="button" onClick={() => setFiles((cur) => cur.filter((_, n) => n !== i))} aria-label={`Remove ${f.name}`}><X size={12} /></button>
              </span>
            ))}
          </div>
        )}
        <textarea
          ref={ref}
          className="composer2__input"
          rows={1}
          value={text}
          placeholder={`Work with ${displayName(bot)}…`}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); void addFiles(e.clipboardData.files); } }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
          }}
          aria-label={`Message ${bot.name}`}
        />
        <div className="composer2__row">
          <button type="button" className="composer2__icon" onClick={() => fileInput.current?.click()} aria-label="Attach files" title="Attach files">
            <Paperclip size={19} />
          </button>
          <input ref={fileInput} type="file" multiple hidden onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ''; }} />
          <span className="composer2__spacer" />
          <span className="composer2__anchor">
            <button type="button" className="composer2__model" onClick={() => setModelOpen(!modelOpen)} aria-haspopup="menu" aria-expanded={modelOpen} title="Choose the model">
              {mode.name} <ChevronDown size={14} />
            </button>
            {modelOpen && (
              <Popover onClose={() => setModelOpen(false)} placement="above" align="right" className="pop--models">
                {MODEL_MODES.map((m) => (
                  <button key={m.id} type="button" role="menuitemradio" aria-checked={m.id === mode.id} className={`pop-model${m.id === mode.id ? ' is-on' : ''}`} onClick={() => setMode(m.id)}>
                    <span className="pop-model__text">
                      <b>{m.name}{m.id === 'auto' && <em>{m.note}</em>}</b>
                      <small>{m.model}</small>
                      {m.id !== 'auto' && <small className="pop-model__note">{m.note}</small>}
                    </span>
                    {m.id === mode.id && <span className="pop-model__check" aria-hidden>✓</span>}
                  </button>
                ))}
              </Popover>
            )}
          </span>
          {inCall && !hasContent ? (
            <button type="button" className="composer2__cta is-call" onClick={endCall} aria-label="End voice call" title="End voice call">
              <AudioLines size={19} />
            </button>
          ) : running && !hasContent ? (
            <button type="button" className="composer2__cta" onClick={stop} aria-label="Stop" title="Stop">
              <Square size={15} fill="currentColor" />
            </button>
          ) : hasContent ? (
            <button type="button" className="composer2__cta" onClick={send} disabled={sending} aria-label="Send" title="Send (Enter)">
              <ArrowUp size={20} strokeWidth={2.4} />
            </button>
          ) : (
            <button
              type="button"
              className={`composer2__cta${recording ? ' is-recording' : dictation.state === 'transcribing' ? ' is-transcribing' : ''}`}
              aria-label={recording ? 'Stop dictation' : 'Dictate'}
              aria-pressed={recording}
              title={recording ? 'Release or click to stop · Esc cancels' : dictation.state === 'transcribing' ? 'Transcribing…' : 'Hold to talk, or click to start'}
              disabled={dictation.state === 'transcribing'}
              onPointerDown={dictation.onPointerDown}
              onPointerUp={dictation.onPointerUp}
              onKeyDown={dictation.onKeyDown}
              onContextMenu={(e) => e.preventDefault()}
            >
              <Mic size={20} />
            </button>
          )}
        </div>
      </div>
      <ComposerTools bot={bot} insert={insertText} onError={setError} />
    </div>
  );
}
