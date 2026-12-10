// Crew desktop app: runs the Crew server on this PC (with Electron's built-in Node) and shows it in a window.
const { app, BrowserWindow, shell, nativeTheme, dialog, Menu, session } = require('electron');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const RESTART_CODE = 75; // the server exits with this after keys are saved
const PREFERRED_PORT = 47821; // a stable address keeps sign-in and settings between launches
const isMac = process.platform === 'darwin';

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

nativeTheme.themeSource = 'dark';

const appDir = path.join(__dirname, 'app');
const dataDir = path.join(app.getPath('userData'), 'data');
const logFile = path.join(app.getPath('userData'), 'server.log');
let win = null;
let server = null;
let port = 0;
let quitting = false;

function sessionSecret() {
  const file = path.join(dataDir, 'session-secret');
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch {
    const s = crypto.randomBytes(32).toString('hex');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file, s, { mode: 0o600 });
    return s;
  }
}

function freePort(want = 0) {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', (e) => (want ? resolve(freePort(0)) : reject(e)));
    srv.listen(want, '127.0.0.1', () => {
      const { port: p } = srv.address();
      srv.close(() => resolve(p));
    });
  });
}

function startServer() {
  fs.mkdirSync(dataDir, { recursive: true });
  const out = fs.openSync(logFile, 'a');
  const url = `http://localhost:${port}`;
  const startedAt = Date.now();
  fs.appendFileSync(logFile, `\n[launcher] ${new Date().toISOString()} starting engine v${app.getVersion()} on port ${port}\n`);
  server = spawn(process.execPath, [path.join(appDir, 'server.mjs')], {
    cwd: appDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_NO_WARNINGS: '1',
      CREW_SUPERVISED: '1',
      CREW_DATA_DIR: dataDir,
      CREW_WEB_DIST: path.join(appDir, 'web'),
      CREW_HOST: '127.0.0.1',
      PORT: String(port),
      APP_URL: url,
      SERVER_URL: url,
      SESSION_SECRET: sessionSecret(),
      LOCAL_LOGIN: '1',
      NODE_PATH: path.join(__dirname, 'node_modules'),
    },
    stdio: ['ignore', out, out],
    windowsHide: true,
  });
  server.on('error', (e) => fs.appendFileSync(logFile, `[launcher] could not start the engine: ${e?.stack ?? e}\n`));
  server.on('exit', (code, signal) => {
    fs.appendFileSync(logFile, `[launcher] engine exited with code ${code}${signal ? ` (${signal})` : ''} after ${Date.now() - startedAt} ms\n`);
    server = null;
    if (quitting) return;
    if (code === RESTART_CODE) {
      startServer(); // keys were saved: come back with the new ones
      return;
    }
    dialog.showErrorBox('Crew stopped', `The Crew engine stopped unexpectedly (code ${code}). Details are in:\n${logFile}`);
    app.quit();
  });
}

async function waitForServer(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (r.ok) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

async function createWindow() {
  win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 900,
    minHeight: 600,
    title: 'Crew',
    backgroundColor: '#121212',
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    // macOS: real window buttons inset over the sidebar (the app leaves room for them).
    ...(isMac ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 20 } } : {}),
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  // macOS needs an app menu for copy/paste and Quit; Windows uses none.
  Menu.setApplicationMenu(isMac ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }]) : null);
  win.once('ready-to-show', () => win.show());
  await win.loadFile(path.join(__dirname, 'loading.html'));

  // App connections (Composio OAuth) open in a small in-app window so they can report back; other links go to the default browser.
  win.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (frameName === 'crew-connect' || url === 'about:blank') {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 720, autoHideMenuBar: true, backgroundColor: '#ffffff' } };
    }
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`http://localhost:${port}`)) {
      e.preventDefault();
      shell.openExternal(url);
    }
  });

  if (await waitForServer()) {
    await win.loadURL(`http://localhost:${port}/`);
    checkForUpdates();
  } else {
    dialog.showErrorBox('Crew could not start', `The Crew engine didn't start in time. Details are in:\n${logFile}`);
    app.quit();
  }
}

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(async () => {
  port = await freePort(PREFERRED_PORT);
  keepCookies();
  startServer();
  await createWindow();
});

app.on('window-all-closed', () => app.quit());
app.on('activate', () => {
  if (!BrowserWindow.getAllWindows().length && port) createWindow();
});
app.on('before-quit', () => {
  quitting = true;
  session.defaultSession.cookies.flushStore().catch(() => {});
  if (server) server.kill();
});

// ---------- sign-in persistence ----------

/** Write cookie changes to disk right away, so a sign-in survives even if the app is force-closed. */
function keepCookies() {
  let t = null;
  session.defaultSession.cookies.on('changed', () => {
    clearTimeout(t);
    t = setTimeout(() => session.defaultSession.cookies.flushStore().catch(() => {}), 300);
  });
}

// ---------- auto-updates (GitHub Releases) ----------

function checkForUpdates() {
  if (!app.isPackaged) return;
  let autoUpdater;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch {
    return;
  }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('error', (e) => fs.appendFileSync(logFile, `[updater] ${e?.message ?? e}\n`));
  autoUpdater.on('update-downloaded', async (info) => {
    const { response } = await dialog.showMessageBox(win, {
      type: 'info',
      buttons: ['Restart now', 'Later'],
      defaultId: 0,
      cancelId: 1,
      title: 'Update ready',
      message: `Crew ${info.version} is ready to install.`,
      detail: 'Restart now to update, or it will install the next time you quit Crew.',
    });
    if (response === 0) {
      quitting = true;
      if (server) server.kill();
      autoUpdater.quitAndInstall();
    }
  });
  const run = () => autoUpdater.checkForUpdates().catch(() => {});
  run();
  setInterval(run, 4 * 60 * 60 * 1000); // every 4 hours
}
