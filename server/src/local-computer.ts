import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type BrowserContext, type Page } from 'playwright-core';
import { env } from './env.js';

/**
 * Local computer: each Bot gets its own browser on this PC (Microsoft Edge or Chrome, driven by
 * playwright-core, nothing to download) plus a private working folder. Used when Orgo isn't configured,
 * so Bots can browse and work without paying for cloud machines.
 */

export const WIDTH = 1280;
export const HEIGHT = 800;
/** Browsers open at once (each uses ~150-300 MB). Set CREW_MAX_BROWSERS on a server. */
const MAX_OPEN = Math.max(1, Number(process.env.CREW_MAX_BROWSERS ?? 4));
const IDLE_CLOSE_MS = 20 * 60_000;

const dataRoot = path.dirname(env.dbPath);
export const filesDir = (botId: string) => path.join(dataRoot, 'files', safe(botId));
const profileDir = (botId: string) => path.join(dataRoot, 'profiles', safe(botId));
function safe(s: string) {
  return s.replace(/[^a-zA-Z0-9_-]/g, '_');
}

type Session = { context: BrowserContext; page: Page; lastUsed: number };
const sessions = new Map<string, Session>();
const opening = new Map<string, Promise<Session>>();

/** Browsers to try, in order. Edge ships with Windows; Chrome is common everywhere. */
const CHANNELS = (process.env.CREW_BROWSER ? [process.env.CREW_BROWSER] : ['msedge', 'chrome']) as string[];
/** Servers: point at an installed Chromium (e.g. /usr/bin/chromium in the Docker image). */
const BROWSER_PATH = process.env.CREW_BROWSER_PATH ?? '';

async function launch(botId: string): Promise<Session> {
  fs.mkdirSync(profileDir(botId), { recursive: true });
  // Keep at most MAX_OPEN browsers; close the least recently used.
  if (sessions.size >= MAX_OPEN) {
    const lru = [...sessions.entries()].sort((a, b) => a[1].lastUsed - b[1].lastUsed)[0];
    if (lru) await closeBrowser(lru[0]);
  }
  let lastErr: unknown;
  for (const channel of BROWSER_PATH ? ['path'] : CHANNELS) {
    try {
      const context = await chromium.launchPersistentContext(profileDir(botId), {
        ...(BROWSER_PATH ? { executablePath: BROWSER_PATH } : { channel }),
        headless: process.env.CREW_BROWSER_HEADED !== '1',
        viewport: { width: WIDTH, height: HEIGHT },
        deviceScaleFactor: 1,
        // Containers: the container is the sandbox (Chromium's own sandbox needs privileges Docker doesn't grant).
        args: ['--no-first-run', '--no-default-browser-check', '--disable-features=Translate', ...(process.env.CREW_BROWSER_NO_SANDBOX === '1' ? ['--no-sandbox', '--disable-dev-shm-usage'] : [])],
      });
      const page = context.pages()[0] ?? (await context.newPage());
      context.on('page', (p) => {
        // Follow new tabs, so the Bot keeps seeing what it just opened.
        const s = sessions.get(botId);
        if (s) s.page = p;
      });
      const s = { context, page, lastUsed: Date.now() };
      sessions.set(botId, s);
      context.on('close', () => sessions.delete(botId));
      return s;
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(`Couldn't start a browser (tried ${CHANNELS.join(', ')}). Install Microsoft Edge or Google Chrome. ${(lastErr as Error)?.message ?? ''}`);
}

async function session(botId: string): Promise<Session> {
  const s = sessions.get(botId);
  if (s && !s.page.isClosed()) {
    s.lastUsed = Date.now();
    return s;
  }
  if (s) sessions.delete(botId);
  let p = opening.get(botId);
  if (!p) {
    p = launch(botId).finally(() => opening.delete(botId));
    opening.set(botId, p);
  }
  return p;
}

export const isOpen = (botId: string) => sessions.has(botId);
export const openBots = () => [...sessions.keys()];

export async function closeBrowser(botId: string) {
  const s = sessions.get(botId);
  sessions.delete(botId);
  await s?.context.close().catch(() => {});
}

export async function closeAll() {
  await Promise.all([...sessions.keys()].map(closeBrowser));
}

// Close browsers nobody has used for a while.
setInterval(() => {
  const cutoff = Date.now() - IDLE_CLOSE_MS;
  for (const [id, s] of sessions) if (s.lastUsed < cutoff) void closeBrowser(id);
}, 60_000).unref?.();

// ---------- actions ----------

export async function screenshot(botId: string): Promise<{ image: string; width: number; height: number; url: string; title: string }> {
  const { page } = await session(botId);
  const buf = await page.screenshot({ type: 'jpeg', quality: 80 });
  return { image: `data:image/jpeg;base64,${buf.toString('base64')}`, width: WIDTH, height: HEIGHT, url: page.url(), title: await page.title().catch(() => '') };
}

/** Raw JPEG for the live viewer, only if this Bot's browser is open. */
export async function frame(botId: string): Promise<Buffer | null> {
  const s = sessions.get(botId);
  if (!s || s.page.isClosed()) return null;
  return s.page.screenshot({ type: 'jpeg', quality: 70 }).catch(() => null);
}

export async function click(botId: string, x: number, y: number, button: 'left' | 'right' | 'middle' = 'left', double = false) {
  const { page } = await session(botId);
  await page.mouse.click(x, y, { button, clickCount: double ? 2 : 1 });
  await settle(page);
}

export async function typeText(botId: string, text: string) {
  const { page } = await session(botId);
  await page.keyboard.type(text, { delay: 8 });
}

const KEY_MAP: Record<string, string> = {
  return: 'Enter', enter: 'Enter', kp_enter: 'Enter', backspace: 'Backspace', delete: 'Delete', escape: 'Escape', esc: 'Escape',
  tab: 'Tab', space: 'Space', page_down: 'PageDown', pagedown: 'PageDown', page_up: 'PageUp', pageup: 'PageUp', home: 'Home', end: 'End',
  up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', ctrl: 'Control', control: 'Control', alt: 'Alt',
  shift: 'Shift', super: 'Meta', cmd: 'Meta', meta: 'Meta', win: 'Meta', insert: 'Insert',
};
/** X11-style combos ("ctrl+l", "Return", "Page_Down") to Playwright key names. */
export function toPlaywrightKeys(keys: string): string {
  return keys
    .split('+')
    .map((k) => {
      const t = k.trim();
      const m = KEY_MAP[t.toLowerCase()];
      if (m) return m;
      if (/^f\d{1,2}$/i.test(t)) return t.toUpperCase();
      return t.length === 1 ? t.toLowerCase() : t;
    })
    .join('+');
}

export async function pressKeys(botId: string, keys: string) {
  const { page } = await session(botId);
  await page.keyboard.press(toPlaywrightKeys(keys));
  await settle(page);
}

export async function scroll(botId: string, x: number, y: number, direction: 'up' | 'down', amount = 3) {
  const { page } = await session(botId);
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, (direction === 'down' ? 1 : -1) * amount * 120);
  await page.waitForTimeout(300);
}

export async function drag(botId: string, a: { start_x: number; start_y: number; end_x: number; end_y: number }) {
  const { page } = await session(botId);
  await page.mouse.move(a.start_x, a.start_y);
  await page.mouse.down();
  await page.mouse.move(a.end_x, a.end_y, { steps: 12 });
  await page.mouse.up();
}

export async function goto(botId: string, url: string) {
  const { page } = await session(botId);
  const target = /^[a-z]+:\/\//i.test(url) ? url : `https://${url}`;
  await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await settle(page);
}

async function settle(page: Page) {
  await page.waitForLoadState('domcontentloaded', { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);
}

// ---------- files & shell ----------

/** Run a command in the Bot's working folder (PowerShell on Windows, bash elsewhere). */
export function runShell(botId: string, command: string, timeoutSec = 120): Promise<{ exit_code: number; output: string }> {
  const cwd = filesDir(botId);
  fs.mkdirSync(cwd, { recursive: true });
  const isWin = process.platform === 'win32';
  const [cmd, args] = isWin ? ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command]] : ['bash', ['-lc', command]];
  return new Promise((resolve) => {
    const child = spawn(cmd, args as string[], { cwd, windowsHide: true, env: { ...process.env, CREW_BOT_FOLDER: cwd } });
    let out = '';
    const add = (d: Buffer) => {
      out += d.toString();
      if (out.length > 200_000) out = out.slice(-100_000);
    };
    child.stdout.on('data', add);
    child.stderr.on('data', add);
    const timer = setTimeout(() => {
      child.kill();
      out += `\n[stopped after ${timeoutSec}s]`;
    }, timeoutSec * 1000);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ exit_code: code ?? -1, output: out });
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      resolve({ exit_code: -1, output: String(e.message) });
    });
  });
}

/** Resolve a path inside the Bot's folder, refusing anything that escapes it. */
export function insideFiles(botId: string, rel = ''): string {
  const root = path.resolve(filesDir(botId));
  const target = path.resolve(root, rel);
  if (target !== root && !target.startsWith(root + path.sep)) throw new Error('Path is outside the Bot folder');
  return target;
}

export function saveFile(botId: string, name: string, content: string): string {
  const file = insideFiles(botId, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
  return file;
}

export function listFiles(botId: string, rel = ''): { name: string; size: number; modifiedAt: number; isDir: boolean }[] {
  const dir = insideFiles(botId, rel);
  fs.mkdirSync(filesDir(botId), { recursive: true });
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).map((d) => {
    const st = fs.statSync(path.join(dir, d.name));
    return { name: d.name, size: st.size, modifiedAt: Math.floor(st.mtimeMs / 1000), isDir: d.isDirectory() };
  });
}
