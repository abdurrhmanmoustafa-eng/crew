import './settings-file.js';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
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

if (!desSelfTest()) throw new Error('DES self-test failed');
initSubagents();
initRooms();

const app = new Hono();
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
  app.use('/*', serveStatic({ root: path.relative(process.cwd(), webDist) }));
  app.get('*', (c) => c.html(fs.readFileSync(path.join(webDist, 'index.html'), 'utf8')));
}

const server = serve({ fetch: app.fetch, port: env.port, hostname: process.env.CREW_HOST ?? undefined }, (info) => console.log(`[crew] server on http://localhost:${info.port} (Claude ${env.simpleModel} + ${env.complexModel}${features.ai ? '' : ', demo mode'})`));
attachVncRelay(server as unknown as Server);
// CREW_NO_SCHEDULER=1 for extra dev/test servers sharing a database copy, so routines and triggers don't fire twice.
if (process.env.CREW_NO_SCHEDULER !== '1') {
  initRoutines(enqueue);
  void initTriggers(enqueue);
initProactive(enqueue);
} else console.log('[crew] scheduler disabled (CREW_NO_SCHEDULER=1)');
startIdleWatcher();
startMemoryConsolidation();
if (env.cloud) startBackups();

// Close local Bot browsers on shutdown.
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { void closeLocalBrowsers().finally(() => process.exit(0)); });
