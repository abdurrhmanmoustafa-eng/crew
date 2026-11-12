import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.js';
import { dataDir } from './settings-file.js';

// Cloud: a consistent copy of the database every day into <data>/backups, keeping the last 14.
// Copy that folder off the server too (see DEPLOY.md) so a lost disk doesn't lose everything.
const KEEP = Math.max(1, Number(process.env.CREW_BACKUP_KEEP ?? 14));
const DAY = 24 * 3600 * 1000;

export function backupNow(): string {
  const dir = path.join(dataDir(), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `crew-${new Date().toISOString().slice(0, 10)}.db`);
  if (fs.existsSync(file)) fs.rmSync(file);
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  const old = fs.readdirSync(dir).filter((f) => /^crew-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -KEEP);
  for (const f of old) fs.rmSync(path.join(dir, f));
  return file;
}

export function startBackups() {
  const run = () => {
    try {
      console.log('[backup] saved', backupNow());
    } catch (e) {
      console.error('[backup] failed', (e as Error).message);
    }
  };
  setTimeout(run, 60_000); // shortly after start, then daily
  setInterval(run, DAY).unref();
}
