import fs from 'node:fs';
import path from 'node:path';

/**
 * API keys saved from the in-app Keys screen. Loaded into process.env before anything else reads it
 * (index.ts imports this module first). Values already set in the real environment win.
 * The file lives next to the database, e.g. %APPDATA%/Crew/data/keys.json in the desktop app.
 */

export const KEY_NAMES = ['ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'CUSTOM_AI_BASE_URL', 'CUSTOM_AI_KEY', 'CUSTOM_AI_EFFICIENT', 'CUSTOM_AI_POWER', 'CUSTOM_AI_MAX', 'COMPOSIO_API_KEY', 'ORGO_API_KEY', 'ORGO_WORKSPACE_ID', 'XAI_API_KEY'] as const;
export type KeyName = (typeof KEY_NAMES)[number];

export const dataDir = (): string =>
  process.env.CREW_DATA_DIR ??
  (process.env.DB_PATH ? path.dirname(process.env.DB_PATH) : new URL('../../data', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

const keysFile = () => path.join(dataDir(), 'keys.json');

/** Keys that came from the real environment (shown as "set outside the app"). */
export const fromEnvironment = new Set<KeyName>();

export function readKeys(): Partial<Record<KeyName, string>> {
  try {
    return JSON.parse(fs.readFileSync(keysFile(), 'utf8'));
  } catch {
    return {};
  }
}

export function writeKeys(next: Partial<Record<KeyName, string>>) {
  fs.mkdirSync(dataDir(), { recursive: true });
  const clean: Partial<Record<KeyName, string>> = {};
  for (const k of KEY_NAMES) if (next[k]?.trim()) clean[k] = next[k]!.trim();
  fs.writeFileSync(keysFile(), JSON.stringify(clean, null, 2), { mode: 0o600 });
}

// Load on import.
for (const k of KEY_NAMES) if (process.env[k]?.trim()) fromEnvironment.add(k);
const saved = readKeys();
for (const k of KEY_NAMES) if (!process.env[k]?.trim() && saved[k]) process.env[k] = saved[k];
