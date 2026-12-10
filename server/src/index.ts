import './settings-file.js';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type Context } from 'hono';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Server } from 'node:http';
import { env, features } from './env.js';
import { api } from './routes.js';
import { attachVncRelay } from './vnc.js';
import { initRoutines } from './routines.js';
import { initTriggers } from './triggers.js';
import { initProactive } from './proactive.js';
import { initSubagents } from './agent/subagents.js';
import { initRooms } from './agent/rooms.js';
import { checkinsApi } from './routes-proactive.js';
import { roomsApi } from './routes-rooms.js';
import { enqueue } from './agent/loop.js';
import { desSelfTest } from './lib/des.js';
import { configApi } from './routes-config.js';
import { localApi } from './routes-local.js';
import { settingsApi } from './routes-settings.js';
import { closeAll as closeLocalBrowsers } from './local-computer.js';
import { startIdleWatcher } from './idle.js';
import { startMemoryConsolidation } from './agent/memory.js';
import { startBackups } from './backup.js';
import { cors } from 'hono/cors';
import { db } from './db.js';
import { lanAddresses, newPairingCode } from './lib/pairing.js';
import { userFromRequest } from './lib/auth.js';

if (!desSelfTest()) throw new Error('DES self-test failed');
initSubagents();
initRooms();

const app = new Hono();
// Phones on the same Wi-Fi (CREW_LAN=1): let the app's web preview on this PC call the API too.
if (process.env.CREW_LAN === '1') {
  app.use('/api/*', cors({ origin: (o) => (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o) ? o : null), allowHeaders: ['Authorization', 'Content-Type', 'X-Crew-Client'], allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] }));
}
app.get('/api/health', (c) => c.json({ ok: true, models: { simple: env.simpleModel, complex: env.complexModel }, features }));
app.route('/api/checkins', checkinsApi);
app.route('/api/rooms', roomsApi);
app.route('/api', settingsApi);
app.route('/api', localApi);
app.route('/api', api);
app.route('/api', configApi);

// Serve the built web app in production.
const webDist = process.env.CREW_WEB_DIST ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
if (fs.existsSync(webDist)) {
  // The public landing page. In the cloud, logged-out visitors to "/" see it; the app itself is also at /app.
  // Looked up on each visit, so a rebuild of the web app is picked up without restarting the server.
  const landing = path.join(webDist, 'landing.html');
  const page = async (c: Context, next: () => Promise<void>) => (fs.existsSync(landing) ? c.html(fs.readFileSync(landing, 'utf8')) : next());
  app.get('/welcome', page);
  app.get('/landing.html', page);
  if (env.cloud) app.get('/', (c, next) => (userFromRequest(c) ? next() : page(c, next)));
  app.use('/*', serveStatic({ root: path.relative(process.cwd(), webDist) }));
  app.get('*', (c) => c.html(fs.readFileSync(path.join(webDist, 'index.html'), 'utf8')));
}

const server = serve({ fetch: app.fetch, port: env.port, hostname: process.env.CREW_HOST ?? undefined }, (info) => console.log(`[crew] server on http://localhost:${info.port} (${features.provider === 'claude' ? `Claude ${env.simpleModel} + ${env.complexModel}` : features.provider === 'custom' ? 'custom AI provider' : features.provider === 'gemini' ? 'Google Gemini' : 'demo mode'})`));
attachVncRelay(server as unknown as Server);
// CREW_NO_SCHEDULER=1 for extra dev/test servers sharing a database copy, so routines and triggers don't fire twice.
if (process.env.CREW_NO_SCHEDULER !== '1') {
  initRoutines(enqueue);
  void initTriggers(enqueue);
initProactive(enqueue);
} else console.log('[crew] scheduler disabled (CREW_NO_SCHEDULER=1)');
startIdleWatcher();
startMemoryConsolidation();
// Daily database copies (last 14) in <data>/backups, on a PC too: a damaged database can be restored.
startBackups();
if (process.env.CREW_LAN === '1' && !env.cloud) {
  // Show a pairing code for the phone app (the person who used Crew most recently), refreshed every hour.
  const announce = () => {
    const u = db.prepare('SELECT u.id, u.name FROM users u LEFT JOIN auth_sessions s ON s.user_id=u.id GROUP BY u.id ORDER BY MAX(s.created_at) DESC, u.created_at ASC LIMIT 1').get() as any;
    if (!u) return console.log('[pair] sign in on this computer first, then restart to get a phone pairing code');
    const { code } = newPairingCode(u.id);
    console.log(`[pair] phone pairing for ${u.name}: address ${lanAddresses().map((a) => `${a}:${env.port}`).join(', ')}  code ${code} (valid 60 min)`);
  };
  announce();
  setInterval(announce, 60 * 60 * 1000).unref();
}

// Close local Bot browsers on shutdown.
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { void closeLocalBrowsers().finally(() => process.exit(0)); });
