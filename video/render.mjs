// Renders web/video.html to an MP4, frame by frame (no screen-recording lag).
//   node render.mjs                 full render to out/crew-launch.mp4
//   node render.mjs --sheet 1,5,9   contact sheet of those seconds (for checking scenes)
// Needs the web dev server: (cd ../web && npx vite --port 5199)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'out');
const FRAMES = path.join(OUT, 'frames');
const FPS = 30;
const URL_ = process.env.FILM_URL ?? 'http://localhost:5199/video.html?render=1';
const args = process.argv.slice(2);
const sheetArg = args.includes('--sheet') ? args[args.indexOf('--sheet') + 1] : null;
const audioOnly = args.includes('--audio-only');
const encodeOnly = args.includes('--encode-only'); // reuse frames + soundtrack already in out/
const vbitrate = args.includes('--bitrate') ? Number(args[args.indexOf('--bitrate') + 1]) : 14_000_000;
const abitrate = vbitrate < 6_000_000 ? 128000 : 192000;
const dest = args.includes('--out') ? args[args.indexOf('--out') + 1] : path.join(OUT, 'crew-launch.mp4');

fs.mkdirSync(FRAMES, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true }).catch(() => chromium.launch({ channel: 'chrome', headless: true }));
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto(URL_, { waitUntil: 'networkidle' });
await page.waitForFunction(() => typeof window.__setTime === 'function');
await page.evaluate(() => document.fonts.ready);
const duration = await page.evaluate(() => window.__duration);

async function frameAt(t, type = 'jpeg') {
  await page.evaluate((x) => window.__setTime(x), t);
  return page.screenshot({ type, quality: type === 'jpeg' ? 92 : undefined, clip: { x: 0, y: 0, width: 1920, height: 1080 } });
}

if (sheetArg) {
  // Contact sheet: 4 columns of 480x270 thumbnails, labeled with their time.
  const times = sheetArg.split(',').map(Number);
  const shots = [];
  for (const t of times) shots.push((await frameAt(t)).toString('base64'));
  const html = `<body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(4,480px);gap:4px;width:1932px">${shots
    .map((b, i) => `<div style="position:relative"><img src="data:image/jpeg;base64,${b}" width=480 height=270 style="display:block"><b style="position:absolute;left:4px;top:4px;background:#e00;color:#fff;font:bold 16px sans-serif;padding:2px 6px">${times[i]}s</b></div>`)
    .join('')}</body>`;
  const sheet = await browser.newPage({ viewport: { width: 1932, height: Math.ceil(times.length / 4) * 274 } });
  await sheet.setContent(html);
  const file = path.join(OUT, `sheet-${times[0]}.jpg`);
  await sheet.screenshot({ path: file, type: 'jpeg', quality: 80, fullPage: true });
  console.log('sheet', file);
  await browser.close();
  process.exit(0);
}

// 0. Build the soundtrack in the film page.
const WAV = path.join(OUT, 'soundtrack.wav');
if (!encodeOnly) {
  console.log('building soundtrack…');
  const wavB64 = await page.evaluate(() => window.__soundtrack());
  fs.writeFileSync(WAV, Buffer.from(wavB64, 'base64'));
  console.log('soundtrack', WAV);
}
if (audioOnly) { await browser.close(); process.exit(0); }

// 1. Capture every frame.
const total = Math.round(duration * FPS);
console.log(`capturing ${total} frames (${duration.toFixed(1)}s)`);
const t0 = Date.now();
for (let i = 0; i < (encodeOnly ? 0 : total); i++) {
  fs.writeFileSync(path.join(FRAMES, `${String(i).padStart(6, '0')}.jpg`), await frameAt(i / FPS));
  if (i % 150 === 0) console.log(`  frame ${i}/${total} (${Math.round((Date.now() - t0) / 1000)}s)`);
}

// 2. Encode in the browser (H.264 via WebCodecs) and write the MP4.
const muxer = fs.readFileSync(path.join(here, 'node_modules/mp4-muxer/build/mp4-muxer.mjs'));
const encodeHtml = `<!doctype html><script type="module">
const VBITRATE = ${vbitrate}, ABITRATE = ${abitrate};
import { Muxer, ArrayBufferTarget } from '/mp4-muxer.mjs';
window.encode = async (total, fps) => {
  const totalFrames = total;
  const actx = new AudioContext({ sampleRate: 48000 });
  const audio = await actx.decodeAudioData(await (await fetch('/soundtrack.wav')).arrayBuffer());
  let acodec = 'mp4a.40.2';
  const acfg = (c) => ({ codec: c, sampleRate: 48000, numberOfChannels: 2, bitrate: ABITRATE });
  let mAudio = 'aac';
  if (!(await AudioEncoder.isConfigSupported(acfg(acodec))).supported) { acodec = 'opus'; mAudio = 'opus'; }
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: 1920, height: 1080, frameRate: fps }, audio: { codec: mAudio, sampleRate: 48000, numberOfChannels: 2 }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  let codec = 'avc1.640028';
  const cfg = (c) => ({ codec: c, width: 1920, height: 1080, bitrate: VBITRATE, framerate: fps, avc: { format: 'avc' } });
  if (!(await VideoEncoder.isConfigSupported(cfg(codec))).supported) codec = 'avc1.4d0028';
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { throw e; } });
  enc.configure(cfg(codec));
  for (let i = 0; i < total; i++) {
    const blob = await (await fetch('/frames/' + String(i).padStart(6, '0') + '.jpg')).blob();
    const bmp = await createImageBitmap(blob);
    const frame = new VideoFrame(bmp, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
    enc.encode(frame, { keyFrame: i % (fps * 2) === 0 });
    frame.close(); bmp.close();
    while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 5));
  }
  await enc.flush();
  // Audio in 1024-sample chunks.
  const aenc = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (e) => { throw e; } });
  aenc.configure(acfg(acodec));
  const L = audio.getChannelData(0), R = audio.getChannelData(1);
  const aTotal = Math.min(audio.length, Math.round((totalFrames / fps) * 48000));
  for (let i = 0; i < aTotal; i += 1024) {
    const n = Math.min(1024, aTotal - i);
    const planar = new Float32Array(n * 2);
    planar.set(L.subarray(i, i + n), 0);
    planar.set(R.subarray(i, i + n), n);
    const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i * 1e6) / 48000), data: planar });
    aenc.encode(ad);
    ad.close();
    while (aenc.encodeQueueSize > 16) await new Promise((r) => setTimeout(r, 2));
  }
  await aenc.flush();
  muxer.finalize();
  const buf = muxer.target.buffer;
  await fetch('/save', { method: 'POST', body: buf });
  return { codec: codec + ' + ' + acodec, bytes: buf.byteLength };
};
</script>`;
const server = http
  .createServer((req, res) => {
    if (req.url === '/') return res.end(encodeHtml);
    if (req.url === '/soundtrack.wav') return fs.createReadStream(WAV).pipe(res.writeHead(200, { 'Content-Type': 'audio/wav' }));
    if (req.url === '/mp4-muxer.mjs') return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(muxer);
    if (req.url.startsWith('/frames/')) return fs.createReadStream(path.join(FRAMES, path.basename(req.url))).pipe(res.writeHead(200, { 'Content-Type': 'image/jpeg' }));
    if (req.url === '/save' && req.method === 'POST') {
      const out = fs.createWriteStream(dest);
      req.pipe(out);
      out.on('finish', () => res.end('ok'));
      return;
    }
    res.writeHead(404).end();
  })
  .listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const enc = await browser.newPage();
await enc.goto(`http://127.0.0.1:${server.address().port}/`);
await enc.waitForFunction(() => typeof window.encode === 'function');
console.log('encoding…');
const result = await enc.evaluate(([n, f]) => window.encode(n, f), [total, FPS]);
console.log(`done: ${dest} (${(result.bytes / 1e6).toFixed(1)} MB, ${result.codec}) in ${Math.round((Date.now() - t0) / 1000)}s`);
server.close();
await browser.close();
