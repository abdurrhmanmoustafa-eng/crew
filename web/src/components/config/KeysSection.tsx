import { useEffect, useRef, useState } from 'react';
import { useStore } from '../../store';

type KeyName = 'ANTHROPIC_API_KEY' | 'GEMINI_API_KEY' | 'CUSTOM_AI_BASE_URL' | 'CUSTOM_AI_KEY' | 'CUSTOM_AI_EFFICIENT' | 'CUSTOM_AI_POWER' | 'CUSTOM_AI_MAX' | 'COMPOSIO_API_KEY' | 'ORGO_API_KEY' | 'ORGO_WORKSPACE_ID' | 'XAI_API_KEY';
type KeyInfo = { set: boolean; hint: string | null; external: boolean };
type KeysResponse = { keys: Record<KeyName, KeyInfo>; features: Record<string, boolean> };
type Check = 'ok' | 'rejected' | 'unreachable';

const KEYS: { name: KeyName; label: string; what: string; link: string; linkLabel: string; placeholder: string; plain?: boolean }[] = [
  { name: 'ANTHROPIC_API_KEY', label: 'Anthropic', what: 'Real answers from Claude (recommended). Without a Claude or Gemini key, Bots give demo replies.', link: 'https://console.anthropic.com/settings/keys', linkLabel: 'Get a key', placeholder: 'sk-ant-…' },
  { name: 'GEMINI_API_KEY', label: 'Google Gemini (budget)', what: 'A cheaper alternative with a free tier. Used when there’s no Anthropic key, and for free voice mode.', link: 'https://aistudio.google.com/apikey', linkLabel: 'Get a free key', placeholder: 'AIza…' },
  { name: 'CUSTOM_AI_BASE_URL', label: 'Custom AI provider: address', what: 'Any service with an OpenAI-compatible API, like OpenRouter (https://openrouter.ai/api/v1). With an address and key, Bots run on it and you can pick any of its models per Bot. Only use providers you trust: your Bots’ chats and app data go to them.', link: 'https://openrouter.ai/keys', linkLabel: 'OpenRouter keys', placeholder: 'https://openrouter.ai/api/v1', plain: true },
  { name: 'CUSTOM_AI_KEY', label: 'Custom AI provider: key', what: 'The API key for that service.', link: 'https://openrouter.ai/keys', linkLabel: 'Get a key', placeholder: 'sk-…' },
  { name: 'CUSTOM_AI_EFFICIENT', label: 'Custom provider: Efficient model (optional)', what: 'Which of its models Efficient uses. Leave empty and Crew picks one.', link: 'https://openrouter.ai/models', linkLabel: 'Browse models', placeholder: 'e.g. anthropic/claude-haiku-5.5', plain: true },
  { name: 'CUSTOM_AI_POWER', label: 'Custom provider: Power model (optional)', what: 'Which model Power and Auto use.', link: 'https://openrouter.ai/models', linkLabel: 'Browse models', placeholder: 'e.g. anthropic/claude-sonnet-5.5', plain: true },
  { name: 'CUSTOM_AI_MAX', label: 'Custom provider: Max model (optional)', what: 'Which model Max uses.', link: 'https://openrouter.ai/models', linkLabel: 'Browse models', placeholder: 'e.g. anthropic/claude-opus-5.5', plain: true },
  { name: 'COMPOSIO_API_KEY', label: 'Composio', what: 'Connect apps like Gmail, Slack and Notion, and sign in with Google.', link: 'https://platform.composio.dev', linkLabel: 'Get a key', placeholder: 'ak_…' },
  { name: 'ORGO_API_KEY', label: 'Orgo (optional)', what: 'Cloud computers for Bots. Without it, Bots use a free browser on this PC.', link: 'https://www.orgo.ai', linkLabel: 'Get a key', placeholder: 'sk_live_…' },
  { name: 'ORGO_WORKSPACE_ID', label: 'Orgo workspace ID', what: 'Only needed with an Orgo key.', link: 'https://www.orgo.ai', linkLabel: 'Orgo', placeholder: 'workspace id' },
  { name: 'XAI_API_KEY', label: 'xAI (voice, optional)', what: 'Instant, natural-sounding voice calls. Without it, voice still works free with Gemini.', link: 'https://console.x.ai', linkLabel: 'Get a key', placeholder: 'xai-…' },
];

async function putKeys(values: Partial<Record<KeyName, string | null>>, keepalive = false) {
  const r = await fetch('/api/settings/keys', {
    method: 'PUT',
    credentials: 'include',
    keepalive,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ values }),
  });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'Could not save');
}

/** Settings → Keys: paste API keys; they are saved on this computer only. */
export function KeysSection() {
  const [data, setData] = useState<KeysResponse | null>(null);
  const [checks, setChecks] = useState<Partial<Record<KeyName, Check>>>({});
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
        // Test the keys in the background so a rejected key is shown as such, not as "missing".
        fetch('/api/settings/keys/check', { credentials: 'include' })
          .then((x) => (x.ok ? x.json() : null))
          .then((x) => x && setChecks(x.status ?? {}))
          .catch(() => {});
      })
      .catch((e) => setError((e as Error).message));

  useEffect(() => {
    load();
  }, []);

  // Never lose pasted keys: anything still unsaved when this screen closes is saved then.
  const pending = useRef<{ draft: typeof draft; removing: Set<KeyName>; saving: boolean }>({ draft, removing, saving: false });
  pending.current = { ...pending.current, draft, removing };
  useEffect(
    () => () => {
      const p = pending.current;
      if (p.saving) return;
      const values = collect(p.draft, p.removing);
      if (Object.keys(values).length) void putKeys(values, true).catch(() => {});
    },
    [],
  );

  const dirty = Object.values(draft).some((v) => v?.trim()) || removing.size > 0;

  const save = async (only?: KeyName) => {
    const values = only ? collect({ [only]: draft[only] }, new Set()) : collect(draft, removing);
    if (!Object.keys(values).length) return;
    pending.current.saving = true;
    setState('saving');
    setError(null);
    try {
      await putKeys(values);
      // What was just sent no longer counts as unsaved.
      setDraft((d) => {
        const n = { ...d };
        for (const k of Object.keys(values)) delete n[k as KeyName];
        return n;
      });
      if (!only) setRemoving(new Set());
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
      await load();
      await useStore.getState().checkAuth();
      setState('done');
      setTimeout(() => setState('idle'), 2500);
    } catch (e) {
      setError((e as Error).message);
      setState('idle');
    } finally {
      pending.current.saving = false;
    }
  };

  const busy = state === 'saving' || state === 'restarting';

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
            const check = checks[k.name];
            const hasDraft = !!draft[k.name]?.trim();
            return (
              <div key={k.name} className="cfg-row keys-row">
                <div className="cfg-row__text">
                  <div className="cfg-row__title">
                    {k.label}{' '}
                    {info?.set && !isRemoving ? (
                      check === 'rejected' ? (
                        <span className="keys-badge keys-badge--bad">Saved · rejected by the service · {info.hint}</span>
                      ) : (
                        <span className="keys-badge keys-badge--on">{check === 'ok' ? 'Working' : 'Added'} · {info.hint}</span>
                      )
                    ) : (
                      <span className="keys-badge">Not added</span>
                    )}
                  </div>
                  <div className="cfg-row__sub">
                    {check === 'rejected' && <b>This key was saved, but the service didn’t accept it. Paste a fresh one. </b>}
                    {k.what}{' '}
                    <a href={k.link} target="_blank" rel="noreferrer">{k.linkLabel}</a>
                    {info?.external && ' · Set outside the app (environment)'}
                  </div>
                  <form
                    className="keys-input"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (hasDraft && !busy) void save(k.name);
                    }}
                  >
                    <input
                      className="text-input"
                      type={k.plain ? 'text' : 'password'}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={info?.set ? (k.plain ? 'Type a new value to replace it' : 'Paste a new key to replace it') : k.placeholder}
                      value={draft[k.name] ?? ''}
                      onChange={(e) => setDraft((d) => ({ ...d, [k.name]: e.target.value }))}
                      aria-label={`${k.label} key`}
                    />
                    {hasDraft && (
                      <button type="submit" className="cfg-btn cfg-btn--primary" disabled={busy}>
                        Save
                      </button>
                    )}
                    {!hasDraft && info?.set && !info.external && (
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
                  </form>
                </div>
              </div>
            );
          })}
        </div>
        <div className="keys-actions">
          <span className="cfg-row__sub">
            {state === 'restarting'
              ? 'Restarting Crew with your new keys…'
              : state === 'done'
                ? 'Saved. Your keys are active.'
                : dirty
                  ? 'You have unsaved changes. They’re also saved automatically when you leave this page.'
                  : 'Press Enter or Save after pasting a key. Saving restarts Crew in the background (a few seconds).'}
          </span>
          <button type="button" className="cfg-btn cfg-btn--primary" disabled={!dirty || busy} onClick={() => void save()}>
            {state === 'saving' ? 'Saving…' : state === 'restarting' ? 'Restarting…' : 'Save all'}
          </button>
        </div>
      </section>
    </>
  );
}

function collect(draft: Partial<Record<KeyName, string>>, removing: Set<KeyName>) {
  const values: Partial<Record<KeyName, string | null>> = {};
  for (const [k, v] of Object.entries(draft)) if (v?.trim()) values[k as KeyName] = v.trim();
  for (const k of removing) values[k] = null;
  return values;
}
