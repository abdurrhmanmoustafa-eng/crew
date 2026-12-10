import OpenAI from 'openai';
import { env } from '../env.js';
import type { Tier } from './claude.js';

/**
 * A custom AI provider: any service with an OpenAI-compatible API (OpenRouter, a company gateway,
 * a local model server…). Set its base URL and key in Settings → Keys. Bots then run on it, and every
 * model it lists can be picked per Bot. Calls go through the same code as Gemini (see gemini.ts).
 */

let client: OpenAI | null = null;
export function customClient(): OpenAI | null {
  if (!env.customBaseUrl || !env.customKey) return null;
  return (client ??= new OpenAI({ apiKey: env.customKey, baseURL: env.customBaseUrl.replace(/\/+$/, ''), timeout: 300_000, maxRetries: 2 }));
}

let cache: { at: number; ids: string[]; error: string | null } | null = null;

/** Every model the provider lists (cached for 10 minutes). */
export async function customModelList(force = false): Promise<{ ids: string[]; error: string | null }> {
  if (!force && cache && Date.now() - cache.at < 10 * 60_000) return cache;
  const c = customClient();
  if (!c) return { ids: [], error: 'No custom provider set' };
  try {
    const list = await c.models.list();
    const ids = [...new Set(list.data.map((m) => m.id).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    cache = { at: Date.now(), ids, error: null };
  } catch (e) {
    cache = { at: Date.now(), ids: cache?.ids ?? [], error: (e as Error).message || 'Could not list models' };
  }
  return cache;
}

const pick = (ids: string[], tests: RegExp[], fallback?: string) => {
  for (const t of tests) {
    const hit = ids.find((id) => t.test(id));
    if (hit) return hit;
  }
  return fallback ?? ids[0] ?? '';
};

/** Which model Efficient, Power and Max use: the ones set in Settings, or a sensible guess from the list. */
export async function customModels(): Promise<Record<Tier, string>> {
  const { ids } = await customModelList();
  const power = env.customPowerModel || pick(ids, [/sonnet/i, /\bgpt-[\d.]+(?!.*mini)/i, /pro\b/i, /max/i]);
  const efficient = env.customEfficientModel || pick(ids, [/haiku/i, /flash/i, /mini/i, /lite/i, /small/i], power);
  const max = env.customMaxModel || pick(ids, [/opus/i, /fable/i, /ultra/i, /max/i, /pro/i], power);
  return { simple: efficient || power, complex: power || efficient, max: max || power || efficient };
}
