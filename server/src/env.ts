import path from 'node:path';
import { dataDir } from './settings-file.js';
import crypto from 'node:crypto';

const opt = (name: string) => (process.env[name] ?? '').trim();

export const env = {
  port: Number(process.env.PORT ?? 8787),
  appUrl: process.env.APP_URL ?? 'http://localhost:5173',
  /** Public URL of this server, used for OAuth callbacks. */
  serverUrl: process.env.SERVER_URL ?? `http://localhost:${process.env.PORT ?? 8787}`,

  /** Claude: Haiku for quick work, Sonnet for harder work. Without a key, Bots run in demo mode. */
  anthropicKey: opt('ANTHROPIC_API_KEY'),
  simpleModel: process.env.CREW_SIMPLE_MODEL ?? 'claude-haiku-5-5',
  complexModel: process.env.CREW_COMPLEX_MODEL ?? 'claude-sonnet-5-5',

  /** xAI is only used for realtime voice calls (optional). */
  xaiKey: opt('XAI_API_KEY'),
  xaiModel: process.env.XAI_MODEL ?? 'grok-4.7',

  /** Composio: app connections, triggers, Google sign-in (optional). */
  composioKey: opt('COMPOSIO_API_KEY'),

  /** Orgo: each user's cloud computer (optional). */
  orgoKey: opt('ORGO_API_KEY'),
  orgoWorkspaceId: process.env.ORGO_WORKSPACE_ID ?? '',
  orgoRamGb: Number(process.env.ORGO_RAM_GB ?? 8),
  orgoCpu: Number(process.env.ORGO_CPU ?? 2),
  orgoResolution: process.env.ORGO_RESOLUTION ?? '1280x800x24',

  /** Set SESSION_SECRET in production; a random one is used for local development. */
  sessionSecret: opt('SESSION_SECRET') || crypto.randomBytes(32).toString('hex'),
  /** Email + name sign-in without a password. On by default until real sign-in is configured. */
  localLogin: process.env.LOCAL_LOGIN !== '0',
  devLogin: process.env.DEV_LOGIN === '1',
  dbPath: process.env.DB_PATH ?? path.join(dataDir(), 'crew.db'),
};

export const features = {
  ai: !!env.anthropicKey,
  voice: !!env.xaiKey,
  apps: !!env.composioKey,
  computer: !!env.orgoKey,
  /** Without Orgo, Bots get a browser and a working folder on this PC. */
  local: !env.orgoKey && process.env.LOCAL_COMPUTER !== '0',
};

if (!features.ai) console.warn('[crew] ANTHROPIC_API_KEY not set: Bots run in demo mode');
if (!features.apps) console.warn('[crew] COMPOSIO_API_KEY not set: app connections are off');
if (!features.computer) console.warn(features.local ? '[crew] ORGO_API_KEY not set: Bots use a local browser on this PC' : '[crew] Bot computers are off');
if (!features.voice) console.warn('[crew] XAI_API_KEY not set: voice calls are off');
