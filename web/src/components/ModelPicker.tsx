import { useEffect, useState } from 'react';
import { ChevronDown, RefreshCw, Search } from 'lucide-react';
import type { Bot } from '@shared/types';
import { configApi } from '../lib/configApi';
import { Popover } from './ComposerTools';

/** What the server runs Bots on, and which models it offers. */
type ModelsInfo = { provider: 'claude' | 'gemini' | 'custom' | 'demo'; tiers: { efficient: string; power: string; max: string } | null; models: string[]; error: string | null };

/** Asked fresh each time (the server keeps its own short cache), so a provider change shows right away. */
function loadModels(refresh = false): Promise<ModelsInfo> {
  return fetch(`/api/models${refresh ? '?refresh=1' : ''}`, { credentials: 'include', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : { provider: 'demo', tiers: null, models: [], error: 'Could not load models' }))
    .catch(() => ({ provider: 'demo', tiers: null, models: [], error: 'Could not load models' }));
}

const MODES = [
  { id: 'auto', name: 'Auto', note: 'Picks the right model for each message' },
  { id: 'efficient', name: 'Efficient', note: 'Fast and light, for quick everyday tasks' },
  { id: 'power', name: 'Power', note: 'Strong all-rounder for research and real work' },
  { id: 'max', name: 'Max', note: 'Most capable, for the hardest jobs' },
] as const;

const CLAUDE_NAMES: Record<string, string> = { efficient: 'Claude Haiku 5.5', power: 'Claude Sonnet 5.5', max: 'Claude Opus 5.5' };

/** "anthropic/claude-sonnet-5.5" → "claude-sonnet-5.5" for the button. */
const shortName = (id: string) => id.split('/').pop() ?? id;

/** The model button in the composer: Auto / Efficient / Power / Max, and every model of a custom provider. */
export function ModelPicker({ bot, onError }: { bot: Bot; onError: (e: string) => void }) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<ModelsInfo | null>(null);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  // Load on mount and again every time the menu opens.
  useEffect(() => { void loadModels().then(setInfo); }, [open]);

  const current = bot.modelMode ?? 'auto';
  const pinned = current.startsWith('model:') ? current.slice(6) : null;
  const mode = MODES.find((m) => m.id === current);
  const label = pinned ? shortName(pinned) : mode?.name ?? 'Auto';

  const choose = (modelMode: Bot['modelMode']) => {
    setOpen(false);
    configApi.updateBot(bot.id, { modelMode }).catch((e) => onError(e.message));
  };
  const refresh = async () => { setRefreshing(true); setInfo(await loadModels(true)); setRefreshing(false); };

  const tierName = (id: string) => {
    if (id === 'auto') return info?.provider === 'claude' ? 'Claude picks Haiku, Sonnet or Opus per message' : info?.tiers ? `${shortName(info.tiers.efficient)} or ${shortName(info.tiers.power)}, per message` : 'Picks the right model for each message';
    if (info?.provider === 'claude') return CLAUDE_NAMES[id];
    const t = info?.tiers?.[id as 'efficient' | 'power' | 'max'];
    return t ? shortName(t) : CLAUDE_NAMES[id];
  };

  // Every model is shown for custom and Gemini providers (Claude's three are already the tiers).
  const all = info && info.provider !== 'claude' ? info.models : [];
  const q = query.trim().toLowerCase();
  const shown = q ? all.filter((m) => m.toLowerCase().includes(q)) : all;

  return (
    <span className="composer2__anchor">
      <button type="button" className="composer2__model" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} title={pinned ?? 'Choose the model'}>
        <span className="composer2__model-name">{label}</span> <ChevronDown size={14} />
      </button>
      {open && (
        <Popover onClose={() => setOpen(false)} placement="above" align="right" className="pop--models">
          {MODES.map((m) => (
            <button key={m.id} type="button" role="menuitemradio" aria-checked={m.id === current} className={`pop-model${m.id === current ? ' is-on' : ''}`} onClick={() => choose(m.id)}>
              <span className="pop-model__text">
                <b>{m.name}{m.id === 'auto' && <em>Recommended</em>}</b>
                <small>{tierName(m.id)}</small>
                {m.id !== 'auto' && <small className="pop-model__note">{m.note}</small>}
              </span>
              {m.id === current && <span className="pop-model__check" aria-hidden>✓</span>}
            </button>
          ))}
          {info && info.provider !== 'claude' && (
            <>
              <div className="pop__label pop-models__head">
                <span>All models{info.provider === 'custom' ? ' from your provider' : ''}</span>
                {info.provider === 'custom' && (
                  <button type="button" className="pop-models__refresh" onClick={refresh} disabled={refreshing} aria-label="Refresh the model list" title="Refresh the model list">
                    <RefreshCw size={12} className={refreshing ? 'lp-spin' : undefined} />
                  </button>
                )}
              </div>
              {all.length > 8 && (
                <label className="pop__search">
                  <Search size={14} />
                  <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search models" aria-label="Search models" />
                </label>
              )}
              <div className="pop__scroll pop-models__list">
                {info.error && !all.length ? (
                  <div className="pop__empty">Couldn’t get the model list: {info.error}</div>
                ) : shown.length === 0 ? (
                  <div className="pop__empty">{q ? `No models match “${query}”.` : 'No models listed.'}</div>
                ) : (
                  shown.map((id) => (
                    <button key={id} type="button" role="menuitemradio" aria-checked={pinned === id} className={`pop-model pop-model--compact${pinned === id ? ' is-on' : ''}`} onClick={() => choose(`model:${id}`)}>
                      <span className="pop-model__text"><b>{shortName(id)}</b>{id.includes('/') && <small>{id.split('/')[0]}</small>}</span>
                      {pinned === id && <span className="pop-model__check" aria-hidden>✓</span>}
                    </button>
                  ))
                )}
              </div>
            </>
          )}
          {info?.provider === 'claude' && <div className="pop__empty pop-models__hint">Want other models? Add a custom AI provider in Settings → Keys.</div>}
        </Popover>
      )}
    </span>
  );
}
