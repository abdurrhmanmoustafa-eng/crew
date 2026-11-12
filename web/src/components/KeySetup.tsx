import { useState } from 'react';
import { BotAvatar } from '../avatar/BotAvatar';
import { useStore } from '../store';
import { useConfigUI } from '../configStore';

const DISMISSED = 'crew.keySetupDismissed';

export const keySetupDismissed = () => {
  try {
    return localStorage.getItem(DISMISSED) === '1';
  } catch {
    return false;
  }
};

/** Save one or more keys, wait for Crew to restart with them, then refresh what the app knows. */
export async function saveKeys(values: Record<string, string | null>): Promise<void> {
  const r = await fetch('/api/settings/keys', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ values }),
  });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'Could not save the key');
  // The engine restarts in the background; wait until it's back.
  await new Promise((res) => setTimeout(res, 1200));
  for (let i = 0; i < 40; i++) {
    try {
      const h = await fetch('/api/health', { cache: 'no-store' });
      if (h.ok) break;
    } catch {
      /* restarting */
    }
    await new Promise((res) => setTimeout(res, 600));
  }
  await useStore.getState().checkAuth();
}

/** First-run screen: paste a Claude key right in the app (no files to edit). */
export function KeySetup({ onClose }: { onClose: () => void }) {
  const [key, setKey] = useState('');
  const [state, setState] = useState<'idle' | 'saving'>('idle');
  const [error, setError] = useState<string | null>(null);
  const looksWrong = key.trim().length > 0 && !key.trim().startsWith('sk-ant-');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!key.trim()) return;
    setState('saving');
    setError(null);
    try {
      await saveKeys({ ANTHROPIC_API_KEY: key.trim() });
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setState('idle');
    }
  };

  const skip = () => {
    try {
      localStorage.setItem(DISMISSED, '1');
    } catch {
      /* ignore */
    }
    onClose();
  };

  return (
    <div className="modal-scrim key-setup" role="dialog" aria-modal="true" aria-label="Connect Claude">
      <form className="key-setup__card" onSubmit={save}>
        <div className="key-setup__bots">
          <BotAvatar shape="dome" color="cyan" size={44} mood="happy" />
          <BotAvatar shape="pod" color="violet" size={56} mood="happy" />
          <BotAvatar shape="tv" color="orange" size={44} mood="happy" />
        </div>
        <h2 className="key-setup__title">Bring your Bots to life</h2>
        <p className="key-setup__sub">
          Crew runs on Claude. Paste your Anthropic API key and your Bots will start doing real work. It stays on this computer.
        </p>
        <ol className="key-setup__steps">
          <li>
            Open{' '}
            <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">
              console.anthropic.com
            </a>{' '}
            and sign in.
          </li>
          <li>Click <b>Create Key</b>, then copy it.</li>
          <li>Paste it below.</li>
        </ol>
        <input
          className="text-input key-setup__input"
          type="password"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          placeholder="sk-ant-…"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          aria-label="Anthropic API key"
        />
        {looksWrong && <div className="key-setup__hint">Anthropic keys usually start with “sk-ant-”.</div>}
        {error && <div className="card__error">{error}</div>}
        <button type="submit" className="btn btn--primary key-setup__save" disabled={!key.trim() || state === 'saving'}>
          {state === 'saving' ? 'Connecting…' : 'Connect Claude'}
        </button>
        <div className="key-setup__foot">
          <button type="button" className="link-btn link-btn--small" onClick={skip}>
            Skip for now and try demo mode
          </button>
          <button
            type="button"
            className="link-btn link-btn--small"
            onClick={() => {
              onClose();
              useConfigUI.getState().openAppSettings('keys');
            }}
          >
            All keys
          </button>
        </div>
      </form>
    </div>
  );
}

/** Small reminder shown above the message box while Crew is in demo mode. */
export function DemoKeyBanner() {
  const ai = useStore((s) => s.features?.ai);
  if (ai !== false) return null;
  return (
    <button type="button" className="demo-banner" onClick={() => useConfigUI.getState().openAppSettings('keys')}>
      <span className="demo-banner__dot" /> Demo mode · <b>Add your Claude key</b> for real answers
    </button>
  );
}
