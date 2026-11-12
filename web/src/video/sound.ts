// The film's soundtrack, built from scratch in the browser: an original music bed, synthesized sound
// effects, and the voice lines from /film/*.wav. Everything is timed from the scene list, so editing
// the film keeps the sound in sync. Returns 48 kHz stereo audio.
import { DURATION, MOVES, NOTIFY_AT, SCENE_STARTS, TR } from './Film';

const SR = 48000;
const S = SCENE_STARTS;

/** Voice lines: file in /film, when it starts (seconds). Swap a file for a real recording to replace it. */
export const VOICES: { file: string; at: number }[] = [
  { file: 'v-ask-nova.wav', at: S[2] + 0.9 },
  { file: 'v-nova-omw.wav', at: S[4] + 1.2 },
  { file: 'v-ask-ledger.wav', at: S[19] + 0.2 },
  { file: 'v-ledger-flag.wav', at: S[21] + 0.3 },
  { file: 'v-good-call.wav', at: S[22] + 0.05 },
];

type Ctx = OfflineAudioContext;

export async function buildSoundtrack(): Promise<AudioBuffer> {
  const len = Math.ceil((DURATION + 0.5) * SR);
  const ctx = new OfflineAudioContext(2, len, SR);

  // Master chain: gentle glue compression, then out.
  const master = ctx.createGain();
  master.gain.value = 1.25;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 3;
  comp.attack.value = 0.01;
  comp.release.value = 0.2;
  master.connect(comp).connect(ctx.destination);

  const music = ctx.createGain();
  music.gain.value = 0.55;
  music.connect(master);
  const sfx = ctx.createGain();
  sfx.gain.value = 0.8;
  sfx.connect(master);
  const voice = ctx.createGain();
  voice.gain.value = 1.0;
  voice.connect(master);

  const noise = makeNoise(ctx);

  // ---------- voices (and duck the music under them) ----------
  for (const v of VOICES) {
    const buf = trimSilence(ctx, await loadAudio(ctx, `/film/${v.file}`));
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const eq = ctx.createBiquadFilter(); // a little warmth and presence
    eq.type = 'peaking';
    eq.frequency.value = 2800;
    eq.gain.value = 3;
    const pan = ctx.createStereoPanner();
    pan.pan.value = 0;
    src.connect(eq).connect(pan).connect(voice);
    src.start(v.at);
    const end = v.at + buf.duration;
    music.gain.setTargetAtTime(0.2, v.at - 0.15, 0.06);
    music.gain.setTargetAtTime(0.55, end + 0.1, 0.25);
  }

  // ---------- music ----------
  writeMusic(ctx, music, noise, S[1] - 0.2, DURATION);

  // ---------- sound effects ----------
  const fx = new Fx(ctx, sfx, noise);
  // Phone wakes, notification chime.
  fx.tick(NOTIFY_AT - 0.22, 0.25);
  fx.chime(NOTIFY_AT + 0.05);
  // A whoosh for every camera move.
  MOVES.forEach((m, i) => fx.whoosh(S[i + 1], m.startsWith('zoom') ? 'deep' : m === 'morph' ? 'soft' : 'air'));
  // Meet Crew: typing, the badge, the bots popping in.
  fx.typing(S[1] + 0.15, 'Meet Crew'.length, 14);
  fx.pop(S[1] + 1.25, 1.2);
  [1.6, 1.75, 1.9, 2.05, 2.2].forEach((a, i) => fx.pop(S[1] + a, 0.85 + i * 0.08));
  // Voice call opens.
  fx.pop(S[2] + 0.05, 0.8);
  fx.blip(S[2] + 0.5);
  // Let in: card, click, join sound.
  fx.pop(S[5], 0.9);
  fx.click(S[5] + 1.25);
  fx.join(S[5] + 1.4);
  fx.pop(S[6] + 0.35, 0.75);
  // Title cards type out.
  for (const [i, text] of [
    [7, 'Digs in and reports back'],
    [12, 'Teams up with your other Bots'],
    [18, 'Looks out for your business'],
    [26, 'Say hello to your new teammates'],
  ] as const)
    fx.typing(S[i] + 0.1, text.length, 30);
  // Research chat and chart.
  fx.message(S[8] + 0.05);
  fx.sweep(S[9] + 0.1, 1.5);
  fx.pop(S[9] + 1.9 + 0.05, 1.4);
  fx.message(S[10] + 0.05);
  fx.ping(S[10] + 0.9);
  fx.ping(S[10] + 1.1, 1.2);
  fx.message(S[10] + 1.9);
  fx.ping(S[11] + 0.9, 0.9);
  // Hand-off in the room.
  fx.message(S[13] + 0.05);
  fx.typing(S[13] + 0.3, 46, 40, 0.5);
  fx.message(S[13] + 2.2);
  fx.ping(S[13] + 3.0);
  // Design file.
  [0.1, 0.25, 0.4, 0.6].forEach((a, i) => fx.pop(S[14] + a, 0.9 + i * 0.1));
  fx.click(S[15] + 1.2);
  fx.typing(S[16] + 0.8, 12, 20, 0.6); // erasing
  fx.typing(S[16] + 1.45, 27, 22);
  [0, 0.15, 0.3, 0.45].forEach((a) => fx.pop(S[17] + a, 0.7));
  // Ledger.
  fx.pop(S[19], 0.8);
  fx.blip(S[19] + 0.4);
  fx.scribble(S[20] + 1.8, 1.2);
  fx.pop(S[22] + 0.05, 1.0);
  // Launch.
  fx.message(S[23] + 0.05);
  fx.rocket(S[23] + 0.2);
  for (let k = 0; k < 14; k++) fx.ping(S[24] + 0.3 + k * 0.22, 0.8 + (k % 5) * 0.1, 0.35);
  fx.click(S[24] + 2.35);
  fx.pop(S[24] + 2.5, 1.1);
  fx.boing(S[25] + 0.05);
  // Lineup and logo.
  [0, 1, 2, 3, 4].forEach((i) => fx.pop(S[27] + 0.05 + i * 0.12, 0.9 + i * 0.12));
  fx.sting(S[28] + 0.1);

  return ctx.startRendering();
}

// ---------- music: original, 110 BPM, I–V–vi–IV in C ----------

const BPM = 110;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const CHORDS = [
  [60, 64, 67], // C
  [59, 62, 67], // G/B
  [57, 60, 64], // Am
  [57, 60, 65], // F/A
];
const ROOTS = [48, 43, 45, 41];

function writeMusic(ctx: Ctx, out: GainNode, noise: AudioBuffer, start: number, end: number) {
  // A short airy delay for the plucks.
  const delay = ctx.createDelay(1);
  delay.delayTime.value = BEAT * 0.75;
  const fb = ctx.createGain();
  fb.gain.value = 0.32;
  const wet = ctx.createGain();
  wet.gain.value = 0.25;
  delay.connect(fb).connect(delay);
  delay.connect(wet).connect(out);

  const bars = Math.ceil((end - start) / BAR) + 1;
  for (let b = 0; b < bars; b++) {
    const t0 = start + b * BAR;
    if (t0 > end - 1.5) break;
    const ci = b % 4;
    const chord = CHORDS[ci];
    const fadeOut = clamp01((end - 2 - t0) / 3); // last few seconds thin out
    // Pad
    for (const n of chord) for (const det of [-7, 7]) pad(ctx, out, mtof(n), det, t0, BAR, 0.022 * fadeOut);
    // Bass on 1 and 3
    for (const k of [0, 2]) bass(ctx, out, mtof(ROOTS[ci]), t0 + k * BEAT, BEAT * 1.6, 0.16 * fadeOut);
    // Plucked arpeggio, 8th notes, from bar 2
    if (b >= 1) {
      const pattern = [0, 1, 2, 1, 2, 0, 1, 2];
      pattern.forEach((p, i) => {
        const tt = t0 + i * (BEAT / 2);
        const g = pluck(ctx, out, mtof(chord[p] + 12), tt, 0.05 * fadeOut);
        g.connect(delay);
      });
    }
    // Drums from bar 2: soft kick on 1 & 3, hats on off-beats, light clap on 2 & 4 from bar 4.
    if (b >= 1) {
      for (const k of [0, 2]) kick(ctx, out, t0 + k * BEAT, 0.42 * fadeOut);
      for (let k = 0; k < 4; k++) hat(ctx, out, noise, t0 + k * BEAT + BEAT / 2, 0.05 * fadeOut);
    }
    if (b >= 3) for (const k of [1, 3]) clap(ctx, out, noise, t0 + k * BEAT, 0.09 * fadeOut);
  }
}

function pad(ctx: Ctx, out: AudioNode, f: number, cents: number, t: number, d: number, g: number) {
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = f;
  o.detune.value = cents;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1100;
  const a = ctx.createGain();
  a.gain.setValueAtTime(0, t);
  a.gain.linearRampToValueAtTime(g, t + 0.35);
  a.gain.setValueAtTime(g, t + d - 0.2);
  a.gain.linearRampToValueAtTime(0, t + d + 0.25);
  o.connect(lp).connect(a).connect(out);
  o.start(t);
  o.stop(t + d + 0.3);
}

function bass(ctx: Ctx, out: AudioNode, f: number, t: number, d: number, g: number) {
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = f;
  const a = ctx.createGain();
  a.gain.setValueAtTime(0, t);
  a.gain.linearRampToValueAtTime(g, t + 0.01);
  a.gain.exponentialRampToValueAtTime(0.0008, t + d);
  o.connect(a).connect(out);
  o.start(t);
  o.stop(t + d + 0.05);
}

function pluck(ctx: Ctx, out: AudioNode, f: number, t: number, g: number): GainNode {
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = f;
  const o2 = ctx.createOscillator();
  o2.type = 'sine';
  o2.frequency.value = f * 2;
  const a = ctx.createGain();
  a.gain.setValueAtTime(0, t);
  a.gain.linearRampToValueAtTime(g, t + 0.004);
  a.gain.exponentialRampToValueAtTime(0.0005, t + 0.45);
  const a2 = ctx.createGain();
  a2.gain.value = 0.3;
  o.connect(a);
  o2.connect(a2).connect(a);
  a.connect(out);
  o.start(t);
  o2.start(t);
  o.stop(t + 0.5);
  o2.stop(t + 0.5);
  return a;
}

function kick(ctx: Ctx, out: AudioNode, t: number, g: number) {
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(130, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
  const a = ctx.createGain();
  a.gain.setValueAtTime(g, t);
  a.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(a).connect(out);
  o.start(t);
  o.stop(t + 0.32);
}

function hat(ctx: Ctx, out: AudioNode, noise: AudioBuffer, t: number, g: number) {
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7500;
  const a = ctx.createGain();
  a.gain.setValueAtTime(g, t);
  a.gain.exponentialRampToValueAtTime(0.0005, t + 0.045);
  s.connect(hp).connect(a).connect(out);
  s.start(t, Math.random());
  s.stop(t + 0.06);
}

function clap(ctx: Ctx, out: AudioNode, noise: AudioBuffer, t: number, g: number) {
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1600;
  bp.Q.value = 0.8;
  const a = ctx.createGain();
  a.gain.setValueAtTime(g, t);
  a.gain.exponentialRampToValueAtTime(0.0005, t + 0.16);
  s.connect(bp).connect(a).connect(out);
  s.start(t, Math.random());
  s.stop(t + 0.18);
}

// ---------- sound effects ----------

class Fx {
  constructor(private ctx: Ctx, private out: AudioNode, private noise: AudioBuffer) {}

  private tone(f: number, t: number, d: number, g: number, type: OscillatorType = 'sine', f2?: number) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d * 0.6);
    const a = this.ctx.createGain();
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(g, t + 0.006);
    a.gain.exponentialRampToValueAtTime(0.0005, t + d);
    o.connect(a).connect(this.out);
    o.start(t);
    o.stop(t + d + 0.02);
  }

  private burst(t: number, d: number, g: number, type: BiquadFilterType, f: number, q = 1, f2?: number) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const flt = this.ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.setValueAtTime(f, t);
    if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t + d);
    flt.Q.value = q;
    const a = this.ctx.createGain();
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(g, t + Math.min(0.01, d / 4));
    a.gain.exponentialRampToValueAtTime(0.0005, t + d);
    s.connect(flt).connect(a).connect(this.out);
    s.start(t, Math.random() * 1.5);
    s.stop(t + d + 0.02);
  }

  /** Two-note bell: the phone notification. */
  chime(t: number) {
    for (const [f, dt] of [[1318.5, 0], [1975.5, 0.11]] as const) {
      this.tone(f, t + dt, 1.1, 0.28);
      this.tone(f * 2.01, t + dt, 0.5, 0.06);
    }
  }
  tick(t: number, g = 0.3) { this.burst(t, 0.02, g, 'highpass', 4000); }
  click(t: number) {
    this.burst(t, 0.03, 0.5, 'bandpass', 2500, 2);
    this.tone(1800, t, 0.04, 0.12);
  }
  pop(t: number, pitch = 1) { this.tone(520 * pitch, t, 0.12, 0.32, 'sine', 980 * pitch); }
  blip(t: number) {
    this.tone(880, t, 0.12, 0.18);
    this.tone(1320, t + 0.09, 0.18, 0.16);
  }
  join(t: number) {
    [660, 880, 1100].forEach((f, i) => this.tone(f, t + i * 0.08, 0.35, 0.16));
  }
  message(t: number) { this.tone(740, t, 0.16, 0.14, 'sine', 990); }
  ping(t: number, pitch = 1, g = 0.18) { this.tone(1500 * pitch, t, 0.22, g); }
  typing(t: number, chars: number, cps: number, g = 0.22) {
    for (let i = 0; i < chars; i++) this.burst(t + i / cps + (Math.random() - 0.5) * 0.01, 0.018, g * (0.7 + Math.random() * 0.5), 'bandpass', 3200 + Math.random() * 1500, 3);
  }
  whoosh(t: number, kind: 'air' | 'deep' | 'soft') {
    const d = TR + 0.15;
    const start = t - 0.1;
    if (kind === 'deep') this.burst(start, d, 0.32, 'bandpass', 300, 1.2, 2200);
    else if (kind === 'soft') this.burst(start, d + 0.3, 0.18, 'lowpass', 600, 0.7, 3000);
    else this.burst(start, d, 0.24, 'bandpass', 900, 1.4, 4000);
  }
  sweep(t: number, d: number) { this.burst(t, d, 0.1, 'bandpass', 400, 3, 3000); }
  scribble(t: number, d: number) {
    for (let i = 0; i < d * 18; i++) this.burst(t + i / 18, 0.05, 0.12, 'bandpass', 2000 + (i % 3) * 600, 4);
  }
  rocket(t: number) { this.burst(t, 1.2, 0.2, 'bandpass', 200, 0.8, 1800); }
  boing(t: number) { this.tone(220, t, 0.45, 0.35, 'sine', 520); }
  sting(t: number) {
    // Final chord (C major add9) with a bright bell on top.
    for (const n of [48, 55, 60, 64, 67, 74]) this.tone(mtof(n), t, 3.2, 0.08, 'triangle');
    this.tone(mtof(84), t + 0.05, 2.2, 0.16);
    this.tone(mtof(91), t + 0.15, 1.6, 0.08);
  }
}

// ---------- helpers ----------

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function makeNoise(ctx: Ctx): AudioBuffer {
  const b = ctx.createBuffer(1, SR * 3, SR);
  const d = b.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < d.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    d[i] = (seed / 4294967296) * 2 - 1;
  }
  return b;
}

async function loadAudio(ctx: Ctx, url: string): Promise<AudioBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`missing ${url}`);
  return ctx.decodeAudioData(await r.arrayBuffer());
}

/** Drop the silence the speech engine pads around each line. */
function trimSilence(ctx: Ctx, b: AudioBuffer): AudioBuffer {
  const d = b.getChannelData(0);
  let s = 0;
  let e = d.length - 1;
  while (s < d.length && Math.abs(d[s]) < 0.01) s++;
  while (e > s && Math.abs(d[e]) < 0.01) e--;
  s = Math.max(0, s - Math.round(0.02 * b.sampleRate));
  e = Math.min(d.length - 1, e + Math.round(0.08 * b.sampleRate));
  const out = ctx.createBuffer(b.numberOfChannels, e - s + 1, b.sampleRate);
  for (let c = 0; c < b.numberOfChannels; c++) out.copyToChannel(b.getChannelData(c).subarray(s, e + 1), c);
  return out;
}

/** 16-bit stereo WAV, base64 (for handing to the renderer). */
export function toWavBase64(b: AudioBuffer): string {
  const n = b.length;
  const ch = 2;
  const buf = new ArrayBuffer(44 + n * ch * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, b.sampleRate, true);
  v.setUint32(28, b.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const L = b.getChannelData(0);
  const R = b.numberOfChannels > 1 ? b.getChannelData(1) : L;
  let o = 44;
  for (let i = 0; i < n; i++) {
    v.setInt16(o, Math.max(-1, Math.min(1, L[i])) * 32767, true);
    v.setInt16(o + 2, Math.max(-1, Math.min(1, R[i])) * 32767, true);
    o += 4;
  }
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
