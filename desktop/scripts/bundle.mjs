// Builds everything the desktop app ships:
//   desktop/app/server.mjs  - the Crew server bundled into one file (playwright-core stays external)
//   desktop/app/web/        - the built web app
//   desktop/build/icon.png  - the app icon rendered from the Crew robot SVG
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const desktop = path.resolve(here, '..');
const root = path.resolve(desktop, '..');
const appDir = path.join(desktop, 'app');

fs.rmSync(appDir, { recursive: true, force: true });
fs.mkdirSync(appDir, { recursive: true });

// 1) Web app
console.log('building web…');
execSync('npx vite build', { cwd: path.join(root, 'web'), stdio: 'inherit' });
fs.cpSync(path.join(root, 'web', 'dist'), path.join(appDir, 'web'), { recursive: true });

// 2) Server
console.log('bundling server…');
await build({
  entryPoints: [path.join(root, 'server', 'src', 'index.ts')],
  outfile: path.join(appDir, 'server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: false,
  minify: false,
  external: ['playwright-core', 'chromium-bidi', 'electron'],
  // Some dependencies still use require(); give ESM output a require().
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'warning',
});

// 3) Icon: render the robot SVG to a 512px PNG with the local browser (playwright-core + Edge/Chrome).
console.log('rendering icon…');
const { chromium } = await import(pathToFileURL(path.join(root, 'node_modules', 'playwright-core', 'index.mjs')).href);
let browser;
for (const channel of ['msedge', 'chrome']) {
  try {
    browser = await chromium.launch({ channel });
    break;
  } catch {
    /* try next */
  }
}
if (browser) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
  const svg = fs.readFileSync(path.join(root, 'web', 'public', 'favicon.svg'), 'utf8');
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', '<svg width="1024" height="1024" ')}</body></html>`);
  await page.screenshot({ path: path.join(desktop, 'build', 'icon.png'), omitBackground: true });
  await browser.close();
} else {
  console.warn('no browser found to render the icon; keeping the existing build/icon.png');
}

console.log('done:', appDir);
