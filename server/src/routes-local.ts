import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { db } from './db.js';
import { features } from './env.js';
import { requireUser, type AuthVars } from './lib/auth.js';
import * as local from './local-computer.js';
import type { ComputerState } from './types.js';

/**
 * Routes for the local computer (no Orgo): each Bot's browser on this PC, its live view and take-over input,
 * and its Library folder. Mounted before the Orgo routes, and only answers when local mode is on.
 */
export const localApi = new Hono<AuthVars>();

const ownBot = (userId: string, id: string) => db.prepare('SELECT * FROM bots WHERE id=? AND user_id=?').get(id, userId) as any;

export function localComputerState(): ComputerState {
  return { status: 'running', orgoId: 'local', error: null, screens: local.openBots().map((botId) => ({ botId, screenId: 'local' })) };
}

for (const p of ['/computer', '/computer/*', '/bots/*']) localApi.use(p, requireUser);

// ---------- computer status ----------

localApi.get('/computer', (c, next) => (features.local ? c.json({ computer: localComputerState() }) : next()));
localApi.post('/computer/ensure', (c, next) => (features.local ? c.json({ computer: localComputerState() }) : next()));
localApi.post('/computer/suspend', async (c, next) => {
  if (!features.local) return next();
  await local.closeAll();
  return c.json({ computer: localComputerState() });
});

// ---------- live view & take-over ----------

/** Latest frame of the Bot's browser (204 when its browser isn't open). */
localApi.get('/bots/:id/screenshot', async (c, next) => {
  if (!features.local) return next();
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  const jpg = await local.frame(b.id);
  if (!jpg) return c.body(null, 204);
  return c.body(new Uint8Array(jpg), 200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' });
});

/** Open the Bot's browser (optionally at a URL) so the user can watch or take over. */
localApi.post('/bots/:id/browser', async (c, next) => {
  if (!features.local) return next();
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  const { url } = await c.req.json<{ url?: string }>().catch(() => ({ url: undefined }));
  try {
    if (url) await local.goto(b.id, url);
    else await local.screenshot(b.id);
    return c.json({ ok: true, width: local.WIDTH, height: local.HEIGHT });
  } catch (e: any) {
    return c.json({ error: String(e?.message ?? e).slice(0, 300) }, 502);
  }
});

localApi.delete('/bots/:id/browser', async (c, next) => {
  if (!features.local) return next();
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  await local.closeBrowser(b.id);
  return c.json({ ok: true });
});

type Input =
  | { type: 'click'; x: number; y: number; button?: 'left' | 'right' | 'middle'; double?: boolean }
  | { type: 'type'; text: string }
  | { type: 'key'; keys: string }
  | { type: 'scroll'; x: number; y: number; direction: 'up' | 'down'; amount?: number };

/** Take-over input from the viewer (coordinates are in the browser's 1280x800 space). */
localApi.post('/bots/:id/input', async (c, next) => {
  if (!features.local) return next();
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  const ev = await c.req.json<Input>().catch(() => null);
  if (!ev) return c.json({ error: 'bad input' }, 400);
  const clamp = (n: number, max: number) => Math.max(0, Math.min(max, Math.round(Number(n) || 0)));
  try {
    if (ev.type === 'click') await local.click(b.id, clamp(ev.x, local.WIDTH), clamp(ev.y, local.HEIGHT), ev.button ?? 'left', !!ev.double);
    else if (ev.type === 'type') await local.typeText(b.id, String(ev.text).slice(0, 5000));
    else if (ev.type === 'key') await local.pressKeys(b.id, String(ev.keys).slice(0, 60));
    else if (ev.type === 'scroll') await local.scroll(b.id, clamp(ev.x, local.WIDTH), clamp(ev.y, local.HEIGHT), ev.direction === 'up' ? 'up' : 'down', Math.min(10, ev.amount ?? 3));
    return c.json({ ok: true });
  } catch (e: any) {
    return c.json({ error: String(e?.message ?? e).slice(0, 300) }, 502);
  }
});

// ---------- library ----------

localApi.get('/bots/:id/files', (c, next) => {
  if (!features.local) return next();
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  const rel = (c.req.query('path') ?? '').replace(/^\/+|\/+$/g, '');
  try {
    const files = local
      .listFiles(b.id, rel)
      .map((f) => ({ ...f, modifiedAt: f.modifiedAt * 1000 }))
      .sort((a, z) => Number(z.isDir) - Number(a.isDir) || z.modifiedAt - a.modifiedAt);
    return c.json({ status: 'ok', path: rel, files });
  } catch (e: any) {
    return c.json({ status: 'error', path: rel, files: [], error: String(e?.message ?? e) });
  }
});

localApi.post('/bots/:id/files/download', async (c, next) => {
  if (!features.local) return next();
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  const { path: rel } = await c.req.json<{ path: string }>().catch(() => ({ path: '' }));
  return c.json({ url: `/api/bots/${b.id}/files/raw?path=${encodeURIComponent(rel ?? '')}` });
});

localApi.get('/bots/:id/files/raw', (c, next) => {
  if (!features.local) return next();
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  try {
    const file = local.insideFiles(b.id, c.req.query('path') ?? '');
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return c.json({ error: 'not found' }, 404);
    const name = path.basename(file);
    return c.body(new Uint8Array(fs.readFileSync(file)), 200, {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${name.replace(/"/g, '')}"`,
    });
  } catch {
    return c.json({ error: 'bad path' }, 400);
  }
});
