import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { features } from './env.js';
import { requireUser, type AuthVars } from './lib/auth.js';
import { KEY_NAMES, fromEnvironment, readKeys, writeKeys, type KeyName } from './settings-file.js';

/** The in-app Keys screen. Only answers on this machine (localhost), never to remote browsers. */
export const settingsApi = new Hono<AuthVars>();
settingsApi.use('/settings/*', requireUser);

const isLocal = (host: string | undefined) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host ?? '');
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
