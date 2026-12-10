import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { db, now } from '../db.js';
import { env, features } from '../env.js';
import { hub } from '../lib/hub.js';

// Crew's model layer: Claude Haiku for quick work, Claude Sonnet for harder work, with a usage ledger.

/** simple = Efficient (Haiku), complex = Power (Sonnet), max = Max (Opus). */
export type Tier = 'simple' | 'complex' | 'max';
export const MODELS: Record<Tier, string> = { simple: env.simpleModel, complex: env.complexModel, max: env.maxModel };

/** A Bot's model setting: Auto lets Crew pick per message; the others pin a model. */
export type ModelMode = 'auto' | 'efficient' | 'power' | 'max';
export const MODE_TIER: Record<Exclude<ModelMode, 'auto'>, Tier> = { efficient: 'simple', power: 'complex', max: 'max' };

let client: Anthropic | null = null;
/** The Claude client, or null in demo mode (no ANTHROPIC_API_KEY). */
export function claude(): Anthropic | null {
  // Claude runs the Bots only when it's the active provider (a custom provider takes over when set).
  if (!env.anthropicKey || features.provider !== 'claude') return null;
  return (client ??= new Anthropic({ apiKey: env.anthropicKey, timeout: 360_000 }));
}

// ---------- usage & cost ----------

db.exec(`
CREATE TABLE IF NOT EXISTS usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  bot_id TEXT,
  model TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'chat',
  input_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  cache_read_tokens INTEGER NOT NULL,
  cache_write_tokens INTEGER NOT NULL,
  cost_usd REAL NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS usage_user ON usage(user_id, created_at);
`);

/** USD per 1M tokens. Cache writes bill at 1.25x input (5-minute TTL). Haiku's cache-read price is assumed at 10% of input. */
const PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1 },
  'claude-sonnet-5': { input: 2, output: 10, cacheRead: 0.2 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  // Gemini paid-tier list prices (free-tier keys aren't charged).
  'gemini-2.5-flash-lite': { input: 0.1, output: 0.4, cacheRead: 0.025 },
  'gemini-2.5-flash': { input: 0.3, output: 2.5, cacheRead: 0.075 },
  'gemini-2.5-pro': { input: 1.25, output: 10, cacheRead: 0.31 },
};

type UsageLike = { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };

export function costOf(model: string, u: UsageLike): number {
  // Longest matching prefix wins (so 'gemini-2.5-flash-lite' isn't priced as 'gemini-2.5-flash').
  const key = Object.keys(PRICES).filter((k) => model.startsWith(k)).sort((a, b) => b.length - a.length)[0] ?? (model.includes('flash-lite') ? 'gemini-2.5-flash-lite' : model.includes('flash') ? 'gemini-2.5-flash' : MODELS.complex);
  const p = PRICES[key] ?? PRICES['claude-sonnet-5-5'];
  const read = u.cache_read_input_tokens ?? 0;
  const write = u.cache_creation_input_tokens ?? 0;
  return (u.input_tokens * p.input + u.output_tokens * p.output + read * p.cacheRead + write * p.input * 1.25) / 1_000_000;
}

export function recordUsage(userId: string, botId: string | null, model: string, u: UsageLike, purpose = 'chat') {
  db.prepare(
    `INSERT INTO usage (user_id, bot_id, model, purpose, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_usd, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(userId, botId, model, purpose, u.input_tokens, u.output_tokens, u.cache_read_input_tokens ?? 0, u.cache_creation_input_tokens ?? 0, costOf(model, u), now());
  hub.emit(userId, { type: 'usage' } as any);
}

export function usageFor(userId: string, sinceMs = 0) {
  const total = db.prepare('SELECT COALESCE(SUM(cost_usd),0) AS cost, COUNT(*) AS calls FROM usage WHERE user_id=? AND created_at>=?').get(userId, sinceMs) as any;
  const byModel = db
    .prepare('SELECT model, COALESCE(SUM(cost_usd),0) AS cost, COUNT(*) AS calls FROM usage WHERE user_id=? AND created_at>=? GROUP BY model ORDER BY cost DESC')
    .all(userId, sinceMs) as any[];
  const byBot = db
    .prepare('SELECT bot_id AS botId, COALESCE(SUM(cost_usd),0) AS cost FROM usage WHERE user_id=? AND created_at>=? AND bot_id IS NOT NULL GROUP BY bot_id')
    .all(userId, sinceMs) as any[];
  return { costUsd: total.cost as number, calls: total.calls as number, byModel, byBot };
}

// ---------- routing ----------

const RouteSchema = z.object({ tier: z.enum(['simple', 'complex']), reason: z.string() });

const ROUTER_SYSTEM = `You route requests for an AI teammate to one of two models.
"simple": greetings, small talk, quick factual answers from general knowledge, short rewrites, saving a preference, questions about the conversation so far.
"complex": anything needing current/online information, research, multi-step work, using a computer or browser, connected apps, planning, long or careful writing, analysis, code, scheduling, delegating to other Bots, or anything a cheaper model might get wrong.
When unsure, choose "complex". Give a reason of at most 10 words.`;

export async function chooseTier(userId: string, botId: string, job: string, text: string): Promise<{ tier: Tier; reason: string }> {
  const c = claude();
  if (!c) return { tier: 'complex', reason: 'demo' };
  try {
    const res = await c.messages.parse({
      model: MODELS.simple,
      max_tokens: 1024,
      output_config: { effort: 'low', format: zodOutputFormat(RouteSchema) },
      system: ROUTER_SYSTEM,
      messages: [{ role: 'user', content: `Teammate's job: ${job || 'general'}\n\nRequest:\n${text.slice(0, 4000)}` }],
    });
    recordUsage(userId, botId, res.model, res.usage, 'router');
    if (res.parsed_output) return res.parsed_output;
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || !(err instanceof Anthropic.APIError)) throw err;
    console.error('[router] failed, defaulting to complex:', err.message);
  }
  return { tier: 'complex', reason: 'router fallback' };
}

// ---------- tool & content conversion ----------

/** OpenAI-style function tools ({type:'function', name, description, parameters}) to Claude tools. */
export function toClaudeTools(tools: any[]): Anthropic.Beta.BetaToolUnion[] {
  const out: Anthropic.Beta.BetaToolUnion[] = [];
  const seen = new Set<string>();
  for (const t of tools) {
    const fn = t?.type === 'function' && t.function ? t.function : t;
    const name = String(fn?.name ?? '');
    if (!name || seen.has(name) || !/^[a-zA-Z0-9_-]{1,64}$/.test(name)) continue;
    seen.add(name);
    const schema = fn.parameters && typeof fn.parameters === 'object' ? { ...fn.parameters } : { type: 'object', properties: {} };
    if (schema.type !== 'object') schema.type = 'object';
    out.push({ name, description: String(fn.description ?? '').slice(0, 4000), input_schema: schema as any });
  }
  return out;
}

/** A tool's output (string, or text/image parts in either API's shape) as tool_result content. */
export function toToolResultContent(output: string | any[]): string | any[] {
  if (typeof output === 'string') return output;
  return output.map((c: any) => {
    if (c?.type === 'input_text' || c?.type === 'text') return { type: 'text', text: String(c.text ?? '') };
    if (c?.type === 'input_image' || c?.type === 'image_url') {
      const url = String(c.image_url ?? c.url ?? '');
      const m = /^data:([^;]+);base64,(.*)$/s.exec(url);
      if (m) return { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } };
      return { type: 'image', source: { type: 'url', url } };
    }
    if (c?.type === 'image') return c;
    return { type: 'text', text: typeof c === 'string' ? c : JSON.stringify(c) };
  });
}
