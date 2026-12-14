import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { db, now } from './db.js';
import { env, features } from './env.js';
import { newId } from './lib/ids.js';
import { hub } from './lib/hub.js';
import { createDeviceToken, createSession, destroySession, isLoopback, requireUser, userFromRequest, type AuthVars } from './lib/auth.js';
import { lanAddresses, newPairingCode, redeemPairingCode } from './lib/pairing.js';
import { hashPassword, rateLimiter, verifyPassword } from './lib/password.js';
import { setPlan, usageStatus } from './plans.js';
import { allLive, appendRow, clearConversation, emitBot, getBot, getBotRow, getRow, listBots, listRoutines, listRows, deleteNoticeRow, listTasks, toRoutine, updateRow } from './store.js';
import { enqueue, interrupt, resolveApproval } from './agent/loop.js';
import { computerState, ensureComputer, refreshComputer, suspendComputer } from './computer.js';
import { orgo } from './orgo.js';
import { AppsNotConfigured, appsKeyProblem, catalog, connectedToolkits, deleteConnection, disconnect, googleProfile, startConnect, startGoogleLogin, toolkitInfo } from './composio.js';
import { runRoutine, scheduleRoutine, unscheduleRoutine } from './routines.js';
import { deleteEventTrigger } from './triggers.js';
import { dispatchRoomMessage } from './agent/rooms.js';
import { voiceApi } from './voice.js';
import { startUltra, stopUltra } from './agent/ultracode.js';
import { filesDir } from './local-computer.js';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { MODELS } from './agent/claude.js';
import { customModelList, customModels } from './agent/custom.js';
import { geminiModels } from './agent/gemini.js';
import type { AvatarColor, AvatarShape, Toolkit } from './types.js';

export const api = new Hono<AuthVars>();

const SHAPES: AvatarShape[] = ['pod', 'dome', 'pill', 'hex', 'bean', 'tv'];
const COLORS: AvatarColor[] = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'violet', 'magenta', 'gray'];

function hashPick<T>(id: string, list: T[]): T {
  let h = 0x811c9dc5;
  for (const ch of id) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return list[h % list.length];
}

function createBot(userId: string, b: { name: string; label?: string; description?: string; instructions?: string; avatarShape?: string; avatarColor?: string; mode?: string; isPrimary?: boolean }) {
  const id = newId('bot');
  const shape = SHAPES.includes(b.avatarShape as AvatarShape) ? b.avatarShape : hashPick(id, SHAPES);
  const color = COLORS.includes(b.avatarColor as AvatarColor) ? b.avatarColor : hashPick(id, COLORS.filter((c) => c !== 'black'));
  db.prepare(
    'INSERT INTO bots(id,user_id,name,label,description,instructions,avatar_shape,avatar_color,mode,is_primary,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
  ).run(id, userId, b.name.trim().slice(0, 60) || 'New Bot', b.label ?? '', b.description ?? '', b.instructions ?? '', shape, color, b.mode === 'teammate' ? 'teammate' : 'personal', b.isPrimary ? 1 : 0, now(), now());
  hub.emit(userId, { type: 'roster' });
  return getBot(id)!;
}

function findOrCreateUser(email: string, name?: string, preferId?: string) {
  const existing = db.prepare('SELECT * FROM users WHERE lower(email)=lower(?)').get(email) as any;
  if (existing) return { id: existing.id as string, isNew: false };
  const id = preferId ?? newId('usr');
  db.prepare('INSERT INTO users(id,email,name,created_at) VALUES (?,?,?,?)').run(id, email, name ?? email.split('@')[0], now());
  createBot(id, { name: 'Quinn', label: 'Chief of Staff', description: 'Your main point of contact. Checks in proactively and coordinates work with your other Bots.', avatarShape: 'pod', avatarColor: 'violet', isPrimary: true });
  return { id, isNew: true };
}

// ---------- auth ----------

api.get('/auth/me', (c) => {
  const user = userFromRequest(c);
  return c.json({ user, devLogin: (env.localLogin && isLoopback(c)) || env.devLogin, google: features.apps, features });
});

api.get('/auth/google/start', async (c) => {
  if (!features.apps) return c.redirect(`${env.appUrl}/?login=failed`);
  const attemptId = newId('login');
  const provisional = newId('usr');
  const cb = `${env.serverUrl}/api/auth/google/callback?attempt=${attemptId}`;
  const { redirectUrl, connectedAccountId } = await startGoogleLogin(provisional, cb);
  db.prepare('INSERT INTO login_attempts(id,provisional_user_id,connected_account_id,created_at) VALUES (?,?,?,?)').run(attemptId, provisional, connectedAccountId ?? null, now());
  return c.redirect(redirectUrl);
});

api.get('/auth/google/callback', async (c) => {
  const attempt = db.prepare('SELECT * FROM login_attempts WHERE id=?').get(c.req.query('attempt') ?? '') as any;
  const caId = c.req.query('connected_account_id') ?? attempt?.connected_account_id;
  if (!attempt || c.req.query('status') === 'failed' || !caId) return c.redirect(`${env.appUrl}/?login=failed`);
  if (attempt.connected_account_id && caId !== attempt.connected_account_id) return c.redirect(`${env.appUrl}/?login=failed`);
  db.prepare('DELETE FROM login_attempts WHERE id=?').run(attempt.id);
  try {
    const profile = await googleProfile(caId);
    const { id, isNew } = findOrCreateUser(profile.email, profile.name, attempt.provisional_user_id);
    // Existing user: the Gmail connection made for sign-in belongs to a throwaway id; remove it.
    if (!isNew && id !== attempt.provisional_user_id) await deleteConnection(caId);
    createSession(c, id);
    return c.redirect(`${env.appUrl}/`);
  } catch (e: any) {
    console.error('[auth] google callback', e);
    return c.redirect(`${env.appUrl}/?login=failed`);
  }
});

api.post('/auth/dev', async (c) => {
  if (!env.localLogin && !env.devLogin) return c.json({ error: 'disabled' }, 403);
  // Password-free sign-in is only for someone sitting at this computer, never from the network.
  if (!env.devLogin && !isLoopback(c)) return c.json({ error: 'Sign in on the computer running Crew, or pair this device.' }, 403);
  const { email, name } = await c.req.json<{ email: string; name?: string }>();
  if (!email?.includes('@')) return c.json({ error: 'email required' }, 400);
  const { id } = findOrCreateUser(email, name);
  createSession(c, id);
  return c.json({ ok: true });
});

// Email + password accounts (the cloud sign-in).
const authLimit = rateLimiter(10, 15 * 60 * 1000); // 10 tries per 15 min per IP + email
const clientIp = (c: any) => (c.req.header('x-forwarded-for') ?? '').split(',')[0].trim() || 'local';
const validEmail = (e: unknown) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim()) && e.length <= 254;

api.post('/auth/signup', async (c) => {
  const { email, name, password, code } = await c.req.json<{ email?: string; name?: string; password?: string; code?: string }>().catch(() => ({} as any));
  if (!authLimit(`signup:${clientIp(c)}`)) return c.json({ error: 'Too many attempts. Try again in a few minutes.' }, 429);
  if (env.signupCode && (code ?? '').trim() !== env.signupCode) return c.json({ error: 'That invite code isn’t right.' }, 403);
  if (!validEmail(email)) return c.json({ error: 'Enter a valid email.' }, 400);
  if (!name?.trim()) return c.json({ error: 'Enter your name.' }, 400);
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) return c.json({ error: 'Use a password of at least 8 characters.' }, 400);
  const exists = db.prepare('SELECT id FROM users WHERE lower(email)=lower(?)').get(email!.trim()) as any;
  if (exists) return c.json({ error: 'An account with that email already exists. Log in instead.' }, 409);
  const { id } = findOrCreateUser(email!.trim(), name.trim().slice(0, 80));
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(password), id);
  if (c.req.header('x-crew-client') === 'app') return c.json({ ok: true, token: createDeviceToken(id) });
  createSession(c, id);
  return c.json({ ok: true });
});

api.post('/auth/login', async (c) => {
  const { email, password } = await c.req.json<{ email?: string; password?: string }>().catch(() => ({} as any));
  if (!validEmail(email) || typeof password !== 'string') return c.json({ error: 'Enter your email and password.' }, 400);
  if (!authLimit(`login:${clientIp(c)}:${email!.toLowerCase()}`)) return c.json({ error: 'Too many attempts. Try again in a few minutes.' }, 429);
  const u = db.prepare('SELECT id, password_hash FROM users WHERE lower(email)=lower(?)').get(email!.trim()) as any;
  if (!u || !verifyPassword(password, u.password_hash)) return c.json({ error: 'Wrong email or password.' }, 401);
  if (c.req.header('x-crew-client') === 'app') return c.json({ ok: true, token: createDeviceToken(u.id) });
  createSession(c, u.id);
  return c.json({ ok: true });
});

// Phone pairing (Crew on your own PC): the PC shows a code, the phone redeems it for a sign-in token.
const pairLimit = rateLimiter(8, 10 * 60 * 1000);
api.post('/auth/pair', async (c) => {
  if (env.cloud) return c.json({ error: 'Sign in with your email and password.' }, 400);
  if (!pairLimit(`pair:${clientIp(c) || 'lan'}:${(c.env as any)?.incoming?.socket?.remoteAddress ?? ''}`)) return c.json({ error: 'Too many tries. Get a new code on your computer and try again in a few minutes.' }, 429);
  const { code } = await c.req.json<{ code?: string }>().catch(() => ({} as any));
  const userId = redeemPairingCode(String(code ?? ''));
  if (!userId) return c.json({ error: 'That code is wrong or expired. Check the code on your computer.' }, 401);
  const u = db.prepare('SELECT id, email, name FROM users WHERE id=?').get(userId) as any;
  return c.json({ ok: true, token: createDeviceToken(userId), user: { id: u.id, email: u.email, name: u.name } });
});

api.post('/auth/logout', (c) => { destroySession(c); return c.json({ ok: true }); });

// everything below requires a session
api.use('/*', async (c, next) => {
  if (c.req.path.startsWith('/api/auth/') || c.req.path.startsWith('/api/apps/callback') || c.req.path === '/api/health') return next();
  return requireUser(c, next);
});

// ---------- phone pairing ----------

api.get('/pair', (c) => {
  if (env.cloud) return c.json({ error: 'Not needed in the cloud: sign in with email and password.' }, 400);
  if (!isLoopback(c)) return c.json({ error: 'Get the pairing code on the computer running Crew.' }, 403);
  return c.json({ ...newPairingCode(c.get('user').id), addresses: lanAddresses(), port: env.port, lan: process.env.CREW_LAN === '1' });
});

// ---------- plan & usage ----------

api.get('/usage', (c) => c.json(usageStatus(c.get('user').id)));

/** Change someone's plan (until payments do it): only for emails listed in ADMIN_EMAILS. */
api.post('/admin/plan', async (c) => {
  const admins = (process.env.ADMIN_EMAILS ?? '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  if (!admins.includes(c.get('user').email.toLowerCase())) return c.json({ error: 'forbidden' }, 403);
  const { email, plan } = await c.req.json<{ email?: string; plan?: string }>().catch(() => ({} as any));
  const u = db.prepare('SELECT id FROM users WHERE lower(email)=lower(?)').get(String(email ?? '')) as any;
  if (!u) return c.json({ error: 'no such user' }, 404);
  try { setPlan(u.id, String(plan)); } catch (e) { return c.json({ error: (e as Error).message }, 400); }
  return c.json({ ok: true, usage: usageStatus(u.id) });
});

// ---------- events (SSE) ----------

api.get('/events', (c) => {
  const user = c.get('user');
  return streamSSE(c, async (stream) => {
    const queue: string[] = [];
    let wake: (() => void) | null = null;
    const unsub = hub.subscribe(user.id, (ev) => { queue.push(JSON.stringify(ev)); wake?.(); });
    stream.onAbort(() => { unsub(); wake?.(); });
    await stream.writeSSE({ data: JSON.stringify({ type: 'hello', serverTime: now() }) });
    while (!stream.aborted) {
      if (!queue.length) {
        await Promise.race([new Promise<void>((r) => (wake = r)), new Promise((r) => setTimeout(r, 20_000))]);
        wake = null;
        if (!queue.length) { await stream.writeSSE({ data: JSON.stringify({ type: 'ping' }) }); continue; }
      }
      while (queue.length) await stream.writeSSE({ data: queue.shift()! });
    }
    unsub();
  });
});

// ---------- bots ----------

const ownBot = (userId: string, id: string) => {
  const b = getBotRow(id);
  return b && b.user_id === userId ? b : null;
};

api.get('/bots', (c) => c.json({ bots: listBots(c.get('user').id), live: allLive(c.get('user').id) }));

api.post('/bots', async (c) => {
  const body = await c.req.json();
  return c.json({ bot: createBot(c.get('user').id, body) });
});

api.patch('/bots/:id', async (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  const p = await c.req.json();
  const cols: Record<string, string> = { name: 'name', label: 'label', description: 'description', instructions: 'instructions', avatarShape: 'avatar_shape', avatarColor: 'avatar_color', mode: 'mode', effort: 'effort', pinned: 'pinned', voice: 'voice', voiceSpeed: 'voice_speed', voiceLanguage: 'voice_language', modelMode: 'model_mode' };
  if (p.modelMode !== undefined && !['auto', 'efficient', 'power', 'max'].includes(p.modelMode) && !/^model:[\w.\-/:@+]{1,160}$/.test(p.modelMode)) return c.json({ error: 'Unknown model setting' }, 400);
  for (const [k, col] of Object.entries(cols)) {
    if (p[k] !== undefined) db.prepare(`UPDATE bots SET ${col}=?, updated_at=? WHERE id=?`).run(typeof p[k] === 'boolean' ? (p[k] ? 1 : 0) : p[k], now(), b.id);
  }
  emitBot(b.id);
  return c.json({ bot: getBot(b.id) });
});

api.delete('/bots/:id', (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  for (const r of listRoutines(b.id)) unscheduleRoutine(r.id);
  db.prepare('DELETE FROM screens WHERE bot_id=?').run(b.id);
  db.prepare('DELETE FROM bots WHERE id=?').run(b.id);
  hub.emit(c.get('user').id, { type: 'roster' });
  return c.json({ ok: true });
});

api.post('/bots/:id/primary', (c) => {
  const user = c.get('user');
  const b = ownBot(user.id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  db.prepare('UPDATE bots SET is_primary = (id = ?) WHERE user_id=?').run(b.id, user.id);
  hub.emit(user.id, { type: 'roster' });
  return c.json({ ok: true });
});

api.post('/bots/:id/read', (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  db.prepare('UPDATE bots SET unread=0 WHERE id=?').run(b.id);
  emitBot(b.id);
  return c.json({ ok: true });
});

// ---------- conversation ----------

api.delete('/bots/:id/rows/:seq', (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  if (!deleteNoticeRow(b.id, Number(c.req.param('seq')))) return c.json({ error: 'Only notices can be removed' }, 400);
  return c.json({ ok: true });
});

api.get('/bots/:id/rows', (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  const beforeSeq = c.req.query('beforeSeq') ? Number(c.req.query('beforeSeq')) : undefined;
  return c.json({ generation: b.generation, rows: listRows(b.id, { beforeSeq, limit: Number(c.req.query('limit') ?? 200) }) });
});

api.post('/bots/:id/messages', async (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  const body = await c.req.json<{ text?: string; files?: { name?: string; mime?: string; data?: string }[] }>();
  const files = (Array.isArray(body.files) ? body.files : [])
    .filter((f) => typeof f?.data === 'string' && f.data.length > 0)
    .slice(0, 6)
    .map((f) => ({ name: String(f.name ?? 'file').slice(0, 120), mime: String(f.mime ?? 'application/octet-stream').slice(0, 80), data: f.data! }));
  if (files.reduce((n, f) => n + f.data.length, 0) > 11_000_000) return c.json({ error: 'Files are too large (8 MB max per message).' }, 413);
  const text = (body.text ?? '').trim() || (files.length ? 'Here are some files.' : '');
  if (!text) return c.json({ error: 'empty' }, 400);
  const row = appendRow(b.id, 'message', { type: 'message', role: 'user', text, ...(files.length ? { attachments: files.map((f) => ({ name: f.name, mime: f.mime })) } : {}) });
  // Group chats dispatch to their member Bots instead of running their own loop.
  if (b.kind === 'room') dispatchRoomMessage(b.id, text, enqueue);
  // Any pending question card is answered by a free-text message.
  else enqueue(b.id, { type: 'user', text, ...(files.length ? { files } : {}) });
  return c.json({ row });
});

api.post('/bots/:id/interrupt', (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  interrupt(b.id);
  // Stop also ends Ultracode, so it doesn't pick the work up again.
  stopUltra(b.id, 'Ultracode stopped.');
  return c.json({ ok: true });
});

// Ultracode: a Bot codes on its own for hours (see agent/ultracode.ts). Needs the Bot's folder on this PC.
api.post('/bots/:id/ultracode', async (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  if (!features.local || features.cloud) return c.json({ error: 'Ultracode needs Crew running on your own computer.' }, 400);
  if (b.kind === 'room') return c.json({ error: 'Ultracode works with a single Bot, not a group chat.' }, 400);
  const { hours } = await c.req.json<{ hours?: number }>().catch(() => ({ hours: undefined }));
  const until = startUltra(b.id, Number(hours) || 2);
  return c.json({ ok: true, until, bot: getBot(b.id) });
});
api.delete('/bots/:id/ultracode', (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  stopUltra(b.id, 'Ultracode stopped.');
  interrupt(b.id);
  return c.json({ ok: true, bot: getBot(b.id) });
});
/** Open the Bot's working folder in File Explorer (only on the computer running Crew). */
api.post('/bots/:id/open-folder', (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  if (!features.local || features.cloud || !isLoopback(c)) return c.json({ error: 'Only on the computer running Crew.' }, 403);
  const dir = filesDir(b.id);
  fs.mkdirSync(dir, { recursive: true });
  const [cmd, args] = process.platform === 'win32' ? ['explorer.exe', [dir]] : process.platform === 'darwin' ? ['open', [dir]] : ['xdg-open', [dir]];
  spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref();
  return c.json({ ok: true, path: dir });
});

api.post('/bots/:id/fresh', (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  interrupt(b.id);
  clearConversation(b.id);
  emitBot(b.id);
  return c.json({ ok: true });
});

api.post('/approvals/:id', async (c) => {
  const { decision } = await c.req.json<{ decision: 'allow' | 'always' | 'deny' }>();
  try { resolveApproval(c.get('user').id, c.req.param('id'), decision); } catch { return c.json({ error: 'not found' }, 404); }
  return c.json({ ok: true });
});

api.post('/bots/:id/cards/:seq/answer', async (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  const row = getRow(b.id, Number(c.req.param('seq')));
  const { answer } = await c.req.json<{ answer: string }>();
  if (!row || row.body.type !== 'card' || row.body.card !== 'question') return c.json({ error: 'not a question' }, 400);
  updateRow(b.id, row.seq, { ...row.body, status: 'answered', answer });
  appendRow(b.id, 'message', { type: 'message', role: 'user', text: answer });
  enqueue(b.id, { type: 'user', text: `[Answer to "${row.body.question}"] ${answer}` });
  return c.json({ ok: true });
});

api.post('/bots/:id/cards/:seq/dismiss', (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  const row = getRow(b.id, Number(c.req.param('seq')));
  if (!row || row.body.type !== 'card') return c.json({ error: 'not a card' }, 400);
  const body: any = { ...row.body, status: row.body.card === 'connect' ? 'skipped' : 'dismissed' };
  updateRow(b.id, row.seq, body);
  if (row.body.card === 'connect') enqueue(b.id, { type: 'system', text: `The user skipped connecting ${row.body.toolkitName}. Continue without it.` });
  return c.json({ ok: true });
});

// ---------- routines / tasks / memories ----------

api.get('/bots/:id/routines', (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  return b ? c.json({ routines: listRoutines(b.id) }) : c.json({ error: 'not found' }, 404);
});

api.patch('/routines/:id', async (c) => {
  const r = db.prepare('SELECT r.* FROM routines r JOIN bots b ON b.id=r.bot_id WHERE r.id=? AND b.user_id=?').get(c.req.param('id'), c.get('user').id) as any;
  if (!r) return c.json({ error: 'not found' }, 404);
  const { enabled } = await c.req.json<{ enabled: boolean }>();
  db.prepare('UPDATE routines SET enabled=? WHERE id=?').run(enabled ? 1 : 0, r.id);
  const next = toRoutine(db.prepare('SELECT * FROM routines WHERE id=?').get(r.id));
  enabled ? scheduleRoutine(next) : unscheduleRoutine(r.id);
  hub.emit(c.get('user').id, { type: 'routines', botId: r.bot_id });
  return c.json({ routine: next });
});

api.post('/routines/:id/run', (c) => {
  const r = db.prepare('SELECT r.* FROM routines r JOIN bots b ON b.id=r.bot_id WHERE r.id=? AND b.user_id=?').get(c.req.param('id'), c.get('user').id) as any;
  if (!r) return c.json({ error: 'not found' }, 404);
  runRoutine(r.id);
  return c.json({ ok: true });
});

api.delete('/routines/:id', async (c) => {
  const r = db.prepare('SELECT r.* FROM routines r JOIN bots b ON b.id=r.bot_id WHERE r.id=? AND b.user_id=?').get(c.req.param('id'), c.get('user').id) as any;
  if (!r) return c.json({ error: 'not found' }, 404);
  unscheduleRoutine(r.id);
  await deleteEventTrigger(r.id);
  db.prepare('DELETE FROM routines WHERE id=?').run(r.id);
  hub.emit(c.get('user').id, { type: 'routines', botId: r.bot_id });
  return c.json({ ok: true });
});

api.get('/bots/:id/tasks', (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  return b ? c.json({ tasks: listTasks(b.id) }) : c.json({ error: 'not found' }, 404);
});

api.get('/tasks', (c) => {
  const rows = db.prepare('SELECT t.* FROM tasks t JOIN bots b ON b.id=t.bot_id WHERE b.user_id=? ORDER BY t.updated_at DESC LIMIT 200').all(c.get('user').id) as any[];
  return c.json({ tasks: rows.map((r) => ({ id: r.id, botId: r.bot_id, title: r.title, state: r.state, note: r.note, updatedAt: r.updated_at })) });
});

api.get('/bots/:id/memories', (c) => {
  const b = ownBot(c.get('user').id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  const rows = db.prepare('SELECT * FROM memories WHERE bot_id=? ORDER BY created_at DESC').all(b.id) as any[];
  return c.json({ memories: rows.map((m) => ({ id: m.id, botId: m.bot_id, text: m.text, createdAt: m.created_at })) });
});

api.delete('/memories/:id', (c) => {
  db.prepare('DELETE FROM memories WHERE id=? AND bot_id IN (SELECT id FROM bots WHERE user_id=?)').run(c.req.param('id'), c.get('user').id);
  return c.json({ ok: true });
});

// ---------- computer ----------

api.get('/computer', async (c) => c.json({ computer: await refreshComputer(c.get('user').id) }));

api.post('/computer/ensure', (c) => {
  const userId = c.get('user').id;
  ensureComputer(userId).catch((e) => console.warn('[computer] ensure failed', e.message));
  return c.json({ computer: computerState(userId) });
});

api.post('/computer/suspend', async (c) => {
  await suspendComputer(c.get('user').id);
  return c.json({ computer: computerState(c.get('user').id) });
});

api.get('/bots/:id/screenshot', async (c) => {
  const user = c.get('user');
  const b = ownBot(user.id, c.req.param('id'));
  if (!b) return c.json({ error: 'not found' }, 404);
  const comp = db.prepare("SELECT orgo_id FROM computers WHERE user_id=? AND status='running'").get(user.id) as any;
  const scr = db.prepare('SELECT screen_id FROM screens WHERE bot_id=?').get(b.id) as any;
  if (!comp?.orgo_id || !scr) return c.body(null, 204);
  try {
    const s = await orgo.screenshot(comp.orgo_id, scr.screen_id);
    const b64 = s.image.replace(/^data:[^,]+,/, '');
    return c.body(Buffer.from(b64, 'base64'), 200, { 'Content-Type': s.mime_type ?? 'image/jpeg', 'Cache-Control': 'no-store' });
  } catch {
    return c.body(null, 204);
  }
});

// ---------- apps (Composio marketplace) ----------

api.get('/apps', async (c) => {
  const user = c.get('user');
  const search = (c.req.query('search') ?? '').toLowerCase();
  const category = c.req.query('category') ?? '';
  const [all, connected] = await Promise.all([catalog(), connectedToolkits(user.id).catch(() => new Set<string>())]);
  let items: Toolkit[] = all.map((t) => ({ ...t, connected: connected.has(t.slug) }));
  if (search) items = items.filter((t) => t.name.toLowerCase().includes(search) || t.slug.includes(search) || t.description?.toLowerCase().includes(search));
  if (category) items = items.filter((t) => t.categories.some((x) => x.toLowerCase() === category.toLowerCase()));
  const categories = [...new Set(all.flatMap((t) => t.categories))].sort();
  const connectedApps = all.filter((t) => connected.has(t.slug)).map((t) => ({ ...t, connected: true }));
  return c.json({ apps: items.slice(0, Number(c.req.query('limit') ?? 2000)), connected: [...connected], connectedApps, categories, total: items.length, setupNeeded: !features.apps || appsKeyProblem !== null, keyProblem: features.apps ? appsKeyProblem : null });
});

api.post('/apps/:slug/connect', async (c) => {
  const user = c.get('user');
  const slug = c.req.param('slug');
  const { botId, seq } = await c.req.json<{ botId?: string; seq?: number }>().catch(() => ({} as any));
  const cb = new URL(`${env.serverUrl}/api/apps/callback`);
  cb.searchParams.set('slug', slug);
  if (botId) cb.searchParams.set('bot', botId);
  if (seq) cb.searchParams.set('seq', String(seq));
  try {
    const r = await startConnect(user.id, slug, cb.toString());
    return c.json(r);
  } catch (e) {
    if (e instanceof AppsNotConfigured) return c.json({ error: e.message }, 400);
    throw e;
  }
});

api.get('/apps/callback', async (c) => {
  const userId = userFromRequest(c)?.id ?? '';
  const slug = c.req.query('slug') ?? '';
  const botId = c.req.query('bot');
  const seq = Number(c.req.query('seq') ?? 0);
  const ok = c.req.query('status') !== 'failed';
  const userExists = db.prepare('SELECT 1 FROM users WHERE id=?').get(userId);
  if (userExists && ok) {
    const connected = await connectedToolkits(userId).catch(() => new Set<string>());
    if (connected.has(slug)) {
      hub.emit(userId, { type: 'connections' });
      if (botId && ownBot(userId, botId)) {
        const info = await toolkitInfo(slug);
        if (seq) {
          const row = getRow(botId, seq);
          if (row?.body.type === 'card' && row.body.card === 'connect') updateRow(botId, seq, { ...row.body, status: 'connected' });
        }
        enqueue(botId, { type: 'system', text: `The user connected ${info?.name ?? slug}. Continue with what you were doing.` });
      }
    }
  }
  return c.html(`<!doctype html><meta charset="utf-8"><title>Connected</title><body style="font-family:system-ui;padding:40px;text-align:center">${ok ? 'Connected. You can close this window.' : 'Connection failed.'}<script>try{window.opener&&window.opener.postMessage({type:'crew-connected',slug:${JSON.stringify(slug)},ok:${ok}},'*')}catch(e){};setTimeout(()=>window.close(),800)</script></body>`);
});

api.delete('/apps/:slug', async (c) => {
  await disconnect(c.get('user').id, c.req.param('slug'));
  hub.emit(c.get('user').id, { type: 'connections' });
  return c.json({ ok: true });
});

api.get('/policies', (c) => c.json({ policies: db.prepare('SELECT tool, mode FROM policies WHERE user_id=?').all(c.get('user').id) }));
api.delete('/policies/:tool', (c) => {
  db.prepare('DELETE FROM policies WHERE user_id=? AND tool=?').run(c.get('user').id, c.req.param('tool'));
  return c.json({ ok: true });
});

api.route('/voice', voiceApi);

// Help menu: "Report an issue or bug" and "Send feedback". Saved for the Crew team to read.
api.post('/feedback', async (c) => {
  const p = await c.req.json<{ kind?: string; text?: string; context?: Record<string, unknown> }>();
  const text = String(p.text ?? '').trim().slice(0, 5000);
  if (!text) return c.json({ error: 'Please describe the problem first.' }, 400);
  const kind = p.kind === 'feedback' ? 'feedback' : 'bug';
  db.prepare('INSERT INTO feedback (user_id, kind, text, context, created_at) VALUES (?, ?, ?, ?, ?)').run(c.get('user').id, kind, text, JSON.stringify(p.context ?? {}).slice(0, 2000), now());
  console.log(`[feedback] new ${kind} report`);
  return c.json({ ok: true });
});

// The models Bots can run on, for the composer's model picker.
api.get('/models', async (c) => {
  const provider = features.provider;
  const named = (ids: Record<string, string>) => ({ efficient: ids.simple, power: ids.complex, max: ids.max });
  if (provider === 'custom') {
    const [{ ids, error }, tiers] = await Promise.all([customModelList(c.req.query('refresh') === '1'), customModels()]);
    return c.json({ provider, tiers: named(tiers), models: ids, error });
  }
  if (provider === 'gemini') {
    const tiers = await geminiModels();
    return c.json({ provider, tiers: named(tiers), models: [...new Set(Object.values(tiers))], error: null });
  }
  if (provider === 'claude') return c.json({ provider, tiers: named(MODELS), models: [], error: null });
  return c.json({ provider, tiers: null, models: [], error: null });
});
