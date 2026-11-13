import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { db, now } from '../db.js';
import { token } from './ids.js';
import type { User } from '../types.js';
import { env } from '../env.js';

const COOKIE = 'crew_session';
const TTL_MS = 30 * 24 * 3600 * 1000;
/** Phones stay signed in longer (they re-pair if it ever expires). */
const DEVICE_TTL_MS = 180 * 24 * 3600 * 1000;

export type AuthVars = { Variables: { user: User } };

/** Browser sign-in: a session cookie. Returns the token too. */
export function createSession(c: Context, userId: string): string {
  const t = token();
  db.prepare('INSERT INTO auth_sessions(token,user_id,created_at,expires_at) VALUES (?,?,?,?)').run(t, userId, now(), now() + TTL_MS);
  setCookie(c, COOKIE, t, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: TTL_MS / 1000, secure: env.cloud && process.env.COOKIE_SECURE !== '0' });
  return t;
}

/** App sign-in (phones): a bearer token, no cookie. */
export function createDeviceToken(userId: string): string {
  const t = token();
  db.prepare('INSERT INTO auth_sessions(token,user_id,created_at,expires_at) VALUES (?,?,?,?)').run(t, userId, now(), now() + DEVICE_TTL_MS);
  return t;
}

export function destroySession(c: Context) {
  const t = tokenOf(c);
  if (t) db.prepare('DELETE FROM auth_sessions WHERE token=?').run(t);
  deleteCookie(c, COOKIE, { path: '/' });
}

export function userFromToken(t: string | undefined): User | null {
  if (!t) return null;
  const r = db
    .prepare('SELECT u.* FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires_at>?')
    .get(t, now()) as any;
  return r ? { id: r.id, email: r.email, name: r.name, avatarUrl: r.avatar_url } : null;
}

export function userFromCookieHeader(cookieHeader: string | undefined): User | null {
  const m = cookieHeader?.split(/;\s*/).find((p) => p.startsWith(`${COOKIE}=`));
  return userFromToken(m ? decodeURIComponent(m.slice(COOKIE.length + 1)) : undefined);
}

/** The session token from "Authorization: Bearer …" (apps) or the cookie (browsers). */
export function tokenOf(c: Context): string | undefined {
  const m = /^Bearer\s+(\S+)$/i.exec(c.req.header('authorization') ?? '');
  return m ? m[1] : getCookie(c, COOKIE);
}

export const userFromRequest = (c: Context): User | null => userFromToken(tokenOf(c));

/** True when the request comes from this computer itself (not from the Wi-Fi or the internet). */
export function isLoopback(c: Context): boolean {
  const addr: string = (c.env as any)?.incoming?.socket?.remoteAddress ?? '';
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

export const requireUser: MiddlewareHandler<AuthVars> = async (c, next) => {
  const u = userFromRequest(c);
  if (!u) return c.json({ error: 'unauthenticated' }, 401);
  c.set('user', u);
  await next();
};
