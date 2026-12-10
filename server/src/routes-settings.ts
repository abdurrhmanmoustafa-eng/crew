import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { features } from './env.js';
import { requireUser, type AuthVars } from './lib/auth.js';
import { KEY_NAMES, fromEnvironment, readKeys, writeKeys, type KeyName } from './settings-file.js';

/** The in-app Keys screen. Only answers on this machine (localhost), never to remote browsers. */
export const settingsApi = new Hono<AuthVars>();
settingsApi.use('/settings/*', requireUser);

// In the cloud, keys live in the server's environment: the Keys screen never answers there.
const isLocal = (host: string | undefined) => !features.cloud && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host ?? '');
const hint = (v: string) => (v.length > 12 ? `${v.slice(0, 7)}…${v.slice(-4)}` : '••••');

settingsApi.get('/settings/keys', (c) => {
  if (!isLocal(c.req.header('host'))) return c.json({ error: 'Keys can only be managed on the computer running Crew.' }, 403);
  const saved = readKeys();
  const keys = Object.fromEntries(
    KEY_NAMES.map((k) => {
      const v = process.env[k]?.trim() || saved[k] || '';
      return [k, { set: !!v, hint: v ? hint(v) : null, external: fromEnvironment.has(k) }];
    }),
  );
  return c.json({ keys, features, restartSupported: process.env.CREW_SUPERVISED === '1' || !!process.env.TSX_WATCH || process.argv.some((a) => a.includes('tsx')) });
});

settingsApi.put('/settings/keys', async (c) => {
  if (!isLocal(c.req.header('host'))) return c.json({ error: 'Keys can only be managed on the computer running Crew.' }, 403);
  const body = await c.req.json<{ values?: Partial<Record<KeyName, string | null>> }>().catch(() => ({ values: undefined }));
  const values: Partial<Record<KeyName, string | null>> = body.values ?? {};
  const next = { ...readKeys() };
  for (const k of KEY_NAMES) {
    if (!(k in values)) continue;
    const v = values[k];
    if (v === null || v === '') delete next[k];
    else if (typeof v === 'string') next[k] = v.trim().slice(0, 500);
  }
  writeKeys(next);
  scheduleRestart();
  return c.json({ saved: true, restarting: true });
});

/** Test each saved key against its service, so a rejected key isn't mistaken for a missing one. */
settingsApi.get('/settings/keys/check', async (c) => {
  if (!isLocal(c.req.header('host'))) return c.json({ error: 'Keys can only be managed on the computer running Crew.' }, 403);
  const saved = readKeys();
  const val = (k: KeyName) => process.env[k]?.trim() || saved[k] || '';
  const probe = async (url: string, headers: Record<string, string>): Promise<'ok' | 'rejected' | 'unreachable'> => {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
      if (r.ok) return 'ok';
      return r.status === 400 || r.status === 401 || r.status === 403 ? 'rejected' : 'unreachable';
    } catch {
      return 'unreachable';
    }
  };
  const checks: Partial<Record<KeyName, Promise<'ok' | 'rejected' | 'unreachable'>>> = {};
  if (val('GEMINI_API_KEY')) checks.GEMINI_API_KEY = probe('https://generativelanguage.googleapis.com/v1beta/openai/models', { Authorization: `Bearer ${val('GEMINI_API_KEY')}` });
  if (val('COMPOSIO_API_KEY')) checks.COMPOSIO_API_KEY = probe('https://backend.composio.dev/api/v3.1/toolkits?limit=1', { 'x-api-key': val('COMPOSIO_API_KEY') });
  if (val('ANTHROPIC_API_KEY')) checks.ANTHROPIC_API_KEY = probe('https://api.anthropic.com/v1/models?limit=1', { 'x-api-key': val('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01' });
  if (val('CUSTOM_AI_BASE_URL') && val('CUSTOM_AI_KEY')) checks.CUSTOM_AI_KEY = probe(`${val('CUSTOM_AI_BASE_URL').replace(/\/+$/, '')}/models`, { Authorization: `Bearer ${val('CUSTOM_AI_KEY')}` });
  if (val('XAI_API_KEY')) checks.XAI_API_KEY = probe('https://api.x.ai/v1/models', { Authorization: `Bearer ${val('XAI_API_KEY')}` });
  const status: Partial<Record<KeyName, string>> = {};
  for (const [k, p] of Object.entries(checks)) status[k as KeyName] = await p!;
  return c.json({ status });
});

/** Restart so the new keys take effect: the desktop app relaunches the server; in development, tsx watch reloads. */
function scheduleRestart() {
  setTimeout(() => {
    if (process.env.CREW_SUPERVISED === '1') process.exit(75);
    try {
      const self = fileURLToPath(import.meta.url);
      const t = new Date();
      fs.utimesSync(self, t, t); // nudges `tsx watch` to reload
    } catch {
      /* production without a supervisor: the user restarts the server */
    }
  }, 400);
}
