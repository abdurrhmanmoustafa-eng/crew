import path from 'node:path';
import { dataDir } from './settings-file.js';
import crypto from 'node:crypto';

const opt = (name: string) => (process.env[name] ?? '').trim();

/** CREW_CLOUD=1: hosted for many users (real accounts, HTTPS, no tools that touch the host machine). */
const CLOUD = process.env.CREW_CLOUD === '1';

export const env = {
  port: Number(process.env.PORT ?? 8787),
  appUrl: process.env.APP_URL ?? 'http://localhost:5173',
  /** Public URL of this server, used for OAuth callbacks. */
  serverUrl: process.env.SERVER_URL ?? `http://localhost:${process.env.PORT ?? 8787}`,

  /** Claude: Haiku for quick work, Sonnet for harder work. Without a key, Bots run in demo mode. */
  anthropicKey: opt('ANTHROPIC_API_KEY'),
  simpleModel: process.env.CREW_SIMPLE_MODEL ?? 'claude-haiku-5-5',
  complexModel: process.env.CREW_COMPLEX_MODEL ?? 'claude-sonnet-5-5',
  maxModel: process.env.CREW_MAX_MODEL ?? 'claude-opus-5-5',

  /** Google Gemini: a budget option (free tier). Used when there's no Anthropic key. */
  geminiKey: opt('GEMINI_API_KEY'),
  /** Optional overrides; otherwise the best available Flash models are picked automatically. */
  geminiSimpleModel: opt('GEMINI_SIMPLE_MODEL'),
  geminiComplexModel: opt('GEMINI_COMPLEX_MODEL'),

  /** A custom OpenAI-compatible provider (OpenRouter etc.). When set, Bots run on it. */
  customBaseUrl: opt('CUSTOM_AI_BASE_URL'),
  customKey: opt('CUSTOM_AI_KEY'),
  /** Optional: which of its models Efficient, Power and Max use (otherwise guessed from its list). */
  customEfficientModel: opt('CUSTOM_AI_EFFICIENT'),
  customPowerModel: opt('CUSTOM_AI_POWER'),
  customMaxModel: opt('CUSTOM_AI_MAX'),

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
  /** Hosted mode (see CLOUD above). */
  cloud: CLOUD,
  /** Cloud: if set, new accounts need this invite code (handy for a private beta). */
  signupCode: opt('SIGNUP_CODE'),
  /** Email + name sign-in without a password: for running Crew on your own PC only. Never on in the cloud unless forced. */
  localLogin: CLOUD ? process.env.LOCAL_LOGIN === '1' : process.env.LOCAL_LOGIN !== '0',
  devLogin: process.env.DEV_LOGIN === '1',
  dbPath: process.env.DB_PATH ?? path.join(dataDir(), 'crew.db'),
};

export const features = {
  ai: !!env.anthropicKey || !!env.geminiKey || (!!env.customBaseUrl && !!env.customKey),
  /** Which provider runs the Bots: a custom provider when set, then Claude, then Gemini. */
  provider: (env.customBaseUrl && env.customKey ? 'custom' : env.anthropicKey ? 'claude' : env.geminiKey ? 'gemini' : 'demo') as 'custom' | 'claude' | 'gemini' | 'demo',
  voice: !!env.xaiKey,
  /** Without xAI, voice still works for free: Gemini transcribes, the PC's own voices speak. */
  freeVoice: !env.xaiKey && !!env.geminiKey,
  apps: !!env.composioKey,
  computer: !!env.orgoKey,
  /** Hosted for many users: email + password accounts, secure cookies, no shell on the server. */
  cloud: CLOUD,
  /** Cloud sign-ups need an invite code. */
  signupCode: CLOUD && !!opt('SIGNUP_CODE'),
  /** Without Orgo, Bots get a browser and a working folder on this PC. */
  local: !env.orgoKey && process.env.LOCAL_COMPUTER !== '0',
};

if (!features.ai) console.warn('[crew] No ANTHROPIC_API_KEY or GEMINI_API_KEY: Bots run in demo mode');
else if (features.provider === 'gemini') console.warn('[crew] Using Google Gemini (no ANTHROPIC_API_KEY set)');
else if (features.provider === 'custom') console.warn(`[crew] Using a custom AI provider (${env.customBaseUrl})`);
if (!features.apps) console.warn('[crew] COMPOSIO_API_KEY not set: app connections are off');
if (!features.computer) console.warn(features.local ? '[crew] ORGO_API_KEY not set: Bots use a local browser on this PC' : '[crew] Bot computers are off');
if (!features.voice) console.warn('[crew] XAI_API_KEY not set: voice calls are off');
