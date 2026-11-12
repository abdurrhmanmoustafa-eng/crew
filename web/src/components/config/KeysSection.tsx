import { useEffect, useState } from 'react';
import { useStore } from '../../store';

type KeyName = 'ANTHROPIC_API_KEY' | 'GEMINI_API_KEY' | 'COMPOSIO_API_KEY' | 'ORGO_API_KEY' | 'ORGO_WORKSPACE_ID' | 'XAI_API_KEY';
type KeyInfo = { set: boolean; hint: string | null; external: boolean };
type KeysResponse = { keys: Record<KeyName, KeyInfo>; features: Record<string, boolean> };

const KEYS: { name: KeyName; label: string; what: string; link: string; linkLabel: string; placeholder: string }[] = [
  { name: 'ANTHROPIC_API_KEY', label: 'Anthropic', what: 'Real answers from Claude (recommended). Without a Claude or Gemini key, Bots give demo replies.', link: 'https://console.anthropic.com/settings/keys', linkLabel: 'Get a key', placeholder: 'sk-ant-…' },
  { name: 'GEMINI_API_KEY', label: 'Google Gemini (budget)', what: 'A cheaper alternative with a free tier. Used when there’s no Anthropic key; Claude gives better results.', link: 'https://aistudio.google.com/apikey', linkLabel: 'Get a free key', placeholder: 'AIza…' },
  { name: 'COMPOSIO_API_KEY', label: 'Composio', what: 'Connect apps like Gmail, Slack and Notion, and sign in with Google.', link: 'https://platform.composio.dev', linkLabel: 'Get a key', placeholder: 'ak_…' },
  { name: 'ORGO_API_KEY', label: 'Orgo (optional)', what: 'Cloud computers for Bots. Without it, Bots use a free browser on this PC.', link: 'https://www.orgo.ai', linkLabel: 'Get a key', placeholder: 'sk_live_…' },
  { name: 'ORGO_WORKSPACE_ID', label: 'Orgo workspace ID', what: 'Only needed with an Orgo key.', link: 'https://www.orgo.ai', linkLabel: 'Orgo', placeholder: 'workspace id' },
  { name: 'XAI_API_KEY', label: 'xAI (voice)', what: 'Live voice calls with your Bots.', link: 'https://console.x.ai', linkLabel: 'Get a key', placeholder: 'xai-…' },
];

/** Settings → Keys: paste API keys; they are saved on this computer only. */
export function KeysSection() {
  const [data, setData] = useState<KeysResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Record<KeyName, string>>>({});
  const [removing, setRemoving] = useState<Set<KeyName>>(new Set());
  const [state, setState] = useState<'idle' | 'saving' | 'restarting' | 'done'>('idle');

  const load = () =>
    fetch('/api/settings/keys', { credentials: 'include' })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? 'Could not load keys');
        setData(d);
      })
      .catch((e) => setError((e as Error).message));

  useEffect(() => {
    load();
  }, []);

  const dirty = Object.values(draft).some((v) => v?.trim()) || removing.size > 0;

  const save = async () => {
    setState('saving');
    setError(null);
    const values: Partial<Record<KeyName, string | null>> = {};
    for (const [k, v] of Object.entries(draft)) if (v?.trim()) values[k as KeyName] = v.trim();
    for (const k of removing) values[k] = null;
    try {
      const r = await fetch('/api/settings/keys', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'Could not save');
      setState('restarting');
      // Wait for the server to come back with the new keys.
      for (let i = 0; i < 40; i++) {
        await new Promise((res) => setTimeout(res, 750));
        try {
          const h = await fetch('/api/health', { cache: 'no-store' });
          if (h.ok && i > 1) break;
        } catch {
          /* restarting */
        }
      }
      setDraft({});
      setRemoving(new Set());
      await load();
      await useStore.getState().checkAuth();
      setState('done');
      setTimeout(() => setState('idle'), 2500);
    } catch (e) {
      setError((e as Error).message);
      setState('idle');
    }
  };

  return (
    <>
      <div className="app-settings__head">
        <h1>Keys</h1>
        <p>API keys for the services Crew uses. They're saved on this computer only and never shown again in full.</p>
      </div>
      {error && <div className="card__error" style={{ marginBottom: 12 }}>{error}</div>}
      <section className="cfg-section">
        <div className="cfg-card">
          {KEYS.map((k) => {
            const info = data?.keys[k.name];
            const isRemoving = removing.has(k.name);
            return (
              <div key={k.name} className="cfg-row keys-row">
                <div className="cfg-row__text">
                  <div className="cfg-row__title">
                    {k.label}{' '}
                    {info?.set && !isRemoving ? (
                      <span className="keys-badge keys-badge--on">Added · {info.hint}</span>
                    ) : (
                      <span className="keys-badge">Not added</span>
                    )}
                  </div>
                  <div className="cfg-row__sub">
                    {k.what}{' '}
                    <a href={k.link} target="_blank" rel="noreferrer">{k.linkLabel}</a>
                    {info?.external && ' · Set outside the app (environment)'}
                  </div>
                  <div className="keys-input">
                    <input
                      className="text-input"
                      type="password"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={info?.set ? 'Paste a new key to replace it' : k.placeholder}
                      value={draft[k.name] ?? ''}
                      onChange={(e) => setDraft((d) => ({ ...d, [k.name]: e.target.value }))}
                      aria-label={`${k.label} key`}
                    />
                    {info?.set && !info.external && (
                      <button
                        type="button"
                        className="cfg-btn cfg-btn--ghost-danger"
                        onClick={() =>
                          setRemoving((s) => {
                            const n = new Set(s);
                            if (n.has(k.name)) n.delete(k.name);
                            else n.add(k.name);
                            return n;
                          })
                        }
                      >
                        {isRemoving ? 'Undo' : 'Remove'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="keys-actions">
          <span className="cfg-row__sub">
            {state === 'restarting' ? 'Restarting Crew with your new keys…' : state === 'done' ? 'Saved. Your keys are active.' : 'Saving restarts Crew in the background (a few seconds).'}
          </span>
          <button type="button" className="cfg-btn cfg-btn--primary" disabled={!dirty || state === 'saving' || state === 'restarting'} onClick={save}>
            {state === 'saving' ? 'Saving…' : state === 'restarting' ? 'Restarting…' : 'Save keys'}
          </button>
        </div>
      </section>
    </>
  );
}
