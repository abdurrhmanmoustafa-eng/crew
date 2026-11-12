// Free voice mode: a hands-free call without xAI. The app listens on the mic and notices when you stop
// talking, Gemini (free tier) turns that into text, the Bot answers through its normal agent (tools,
// memory and apps included), and the PC's built-in voices read the answer aloud.
import type { Row } from '@shared/types';
import { api } from '../lib/api';
import { sortedRows, useStore } from '../store';
import { voiceApi } from './api';
import { MicCapture, RATE, createAudioContext, micErrorMessage, openMic, pcmToWavBase64 } from './audio';
import { useVoice, type Caption } from './call';

const setV = (p: Partial<ReturnType<typeof useVoice.getState>>) => useVoice.setState(p);

const FRAME_MS = 40;
const PREROLL_FRAMES = 8; // keep ~320 ms before speech starts so the first word isn't clipped
const END_SILENCE_MS = 900; // a pause this long ends what you said
const MIN_SPEECH_MS = 350;
const MAX_UTTERANCE_MS = 60_000;
const REPLY_TIMEOUT_MS = 180_000;
const MAX_SPOKEN_CHARS = 700;

type Phase = 'listening' | 'thinking' | 'speaking';

export class FreeCall {
  ended = false;
  private readonly ctx: AudioContext;
  private mic: MicCapture | null = null;
  private phase: Phase = 'thinking';
  // voice activity detection
  private noise = 0.02;
  private preroll: Int16Array[] = [];
  private chunks: Int16Array[] = [];
  private speechMs = 0;
  private recording = false;
  private lastVoiceAt = 0;
  private startedAt = 0;
  // speech output
  private speakTick = 0;
  private voice: SpeechSynthesisVoice | null = null;
  private unsub: (() => void) | null = null;
  private replyTimer: ReturnType<typeof setTimeout> | null = null;
  private seq = 0;

  constructor(readonly botId: string) {
    // Created inside the click so audio is allowed to start.
    this.ctx = createAudioContext();
  }

  micLevel() { return this.phase === 'listening' && !useVoice.getState().muted ? this.mic?.level ?? 0 : 0; }
  /** Rough output level for the speaking animation (speechSynthesis has no audio graph to measure). */
  outLevel() {
    if (this.phase !== 'speaking') return 0;
    this.speakTick += 0.35;
    return 0.35 + 0.25 * Math.abs(Math.sin(this.speakTick)) + 0.1 * Math.abs(Math.sin(this.speakTick * 2.7));
  }

  async start() {
    setV({ status: 'connecting', botId: this.botId, callId: null, muted: false, speaking: false, listening: false, thinking: false, working: [], captions: [], error: null, startedAt: null });
    if (typeof speechSynthesis === 'undefined') { this.end('Voice replies aren’t supported here.'); return; }
    let stream: MediaStream;
    try {
      stream = await openMic();
    } catch (e) {
      this.end(micErrorMessage(e));
      return;
    }
    if (this.ended) { stream.getTracks().forEach((t) => t.stop()); return; }
    try {
      this.mic = new MicCapture(this.ctx, stream, (pcm) => this.onFrame(pcm));
      await this.mic.start();
      this.voice = await pickVoice(this.bot()?.voiceLanguage);
    } catch (e) {
      this.end((e as Error).message || 'Could not start the call');
      return;
    }
    if (this.ended) return;
    setV({ status: 'live', startedAt: Date.now() });
    const bot = this.bot();
    await this.say(`Hi, it's ${bot?.name ?? 'your Bot'}. What can I do for you?`);
    this.listen();
  }

  setMuted(m: boolean) {
    if (this.mic) this.mic.muted = m;
    if (m) this.resetUtterance();
    setV({ muted: m, listening: false });
  }

  // ---------- listening ----------

  private listen() {
    if (this.ended) return;
    this.phase = 'listening';
    this.resetUtterance();
    setV({ thinking: false, speaking: false, listening: false });
  }

  private resetUtterance() {
    this.preroll = [];
    this.chunks = [];
    this.speechMs = 0;
    this.recording = false;
  }

  private onFrame(pcm: Int16Array) {
    if (this.ended || this.phase !== 'listening' || useVoice.getState().muted) return;
    let peak = 0;
    for (let i = 0; i < pcm.length; i++) { const a = Math.abs(pcm[i]); if (a > peak) peak = a; }
    const level = peak / 32768;
    const voiced = level > Math.max(0.05, this.noise * 3);
    // Track background noise while nobody is talking.
    if (!voiced) this.noise = this.noise * 0.95 + level * 0.05;
    const now = Date.now();

    if (!this.recording) {
      this.preroll.push(pcm);
      if (this.preroll.length > PREROLL_FRAMES) this.preroll.shift();
      if (voiced) {
        this.recording = true;
        this.startedAt = now;
        this.lastVoiceAt = now;
        this.chunks = [...this.preroll];
        this.preroll = [];
        setV({ listening: true });
      }
      return;
    }
    this.chunks.push(pcm);
    if (voiced) { this.lastVoiceAt = now; this.speechMs += FRAME_MS; }
    if (now - this.lastVoiceAt > END_SILENCE_MS || now - this.startedAt > MAX_UTTERANCE_MS) {
      const chunks = this.chunks;
      const enough = this.speechMs >= MIN_SPEECH_MS;
      this.resetUtterance();
      setV({ listening: false });
      if (enough) void this.handleUtterance(chunks);
    }
  }

  // ---------- one exchange: transcribe, ask the Bot, speak the answer ----------

  private async handleUtterance(chunks: Int16Array[]) {
    this.phase = 'thinking';
    setV({ thinking: true });
    const id = `u${++this.seq}`;
    this.caption(id, 'user', '…', false);
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const pcm = new Int16Array(total);
    let o = 0;
    for (const c of chunks) { pcm.set(c, o); o += c.length; }

    let text = '';
    try {
      text = await voiceApi.freeTranscribe(pcmToWavBase64(to16k(pcm), 16000), this.bot()?.voiceLanguage, this.botId);
    } catch (e) {
      if (this.ended) return;
      this.dropCaption(id);
      await this.say((e as Error).message || 'Sorry, I didn’t catch that.');
      this.listen();
      return;
    }
    if (this.ended) return;
    if (!text.trim()) { this.dropCaption(id); this.listen(); return; }
    this.caption(id, 'user', text, true);
    if (/^(bye|goodbye|hang up|end (the )?call|that'?s all)[.!]?$/i.test(text.trim())) {
      await this.say('Talk soon!');
      this.end();
      return;
    }

    let sent: Row;
    try {
      sent = (await api.send(this.botId, text)).row;
    } catch (e) {
      if (this.ended) return;
      await this.say('Sorry, I couldn’t send that. Try again.');
      this.listen();
      return;
    }
    const reply = await this.waitForReply(sent.seq);
    if (this.ended) return;
    if (reply) {
      const rid = `a${this.seq}`;
      this.caption(rid, 'assistant', reply, true);
      await this.say(forSpeech(reply));
    }
    this.listen();
  }

  /** Wait until the Bot has finished its turn after `afterSeq`, then return what it wrote. */
  private waitForReply(afterSeq: number): Promise<string> {
    return new Promise((resolve) => {
      let settledSince = 0;
      let notedApproval = false;
      const finish = (text: string) => {
        this.unsub?.();
        this.unsub = null;
        if (this.replyTimer) clearTimeout(this.replyTimer);
        this.replyTimer = null;
        resolve(text);
      };
      const check = () => {
        if (this.ended) return finish('');
        const st = useStore.getState();
        const live = st.live[this.botId];
        const after = sortedRows(st.transcripts[this.botId]).filter((r) => r.seq > afterSeq);
        if (live?.awaiting && !notedApproval) {
          notedApproval = true;
          return finish(`I need your OK on screen first: ${live.awaiting.reason}`);
        }
        const replies = after.filter((r) => r.body.type === 'message' && r.body.role === 'assistant');
        const streaming = replies.some((r) => r.body.type === 'message' && r.body.streaming);
        const done = !live?.isRunning && !streaming && replies.length > 0;
        if (!done) { settledSince = 0; return; }
        // Back-to-back steps can briefly look idle; wait a beat.
        if (!settledSince) { settledSince = Date.now(); setTimeout(check, 900); return; }
        if (Date.now() - settledSince < 800) return;
        finish(replies.map((r) => (r.body.type === 'message' ? r.body.text : '')).join('\n\n').trim());
      };
      this.unsub = useStore.subscribe(check);
      this.replyTimer = setTimeout(() => finish('This is taking a while. I’ll put the answer in the chat when it’s ready.'), REPLY_TIMEOUT_MS);
      check();
    });
  }

  // ---------- speaking ----------

  private say(text: string): Promise<void> {
    if (this.ended || !text.trim()) return Promise.resolve();
    this.phase = 'speaking';
    setV({ speaking: true, thinking: false, listening: false });
    const speed = this.bot()?.voiceSpeed ?? 1;
    // Chrome cuts off long utterances, so speak sentence by sentence.
    const parts = text.match(/[^.!?\n]+[.!?]*\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
    return new Promise((resolve) => {
      let i = 0;
      let guard: ReturnType<typeof setTimeout> | null = null;
      const next = () => {
        if (guard) clearTimeout(guard);
        if (this.ended || i >= parts.length) { setV({ speaking: false }); resolve(); return; }
        const sentence = parts[i++];
        const u = new SpeechSynthesisUtterance(sentence);
        if (this.voice) { u.voice = this.voice; u.lang = this.voice.lang; }
        u.rate = Math.max(0.5, Math.min(2, speed));
        let done = false;
        const once = () => { if (!done) { done = true; next(); } };
        u.onend = once;
        u.onerror = once;
        // Some speech engines never report the end; don't let the call hang.
        guard = setTimeout(once, 3000 + (sentence.length * 110) / u.rate);
        speechSynthesis.speak(u);
      };
      speechSynthesis.cancel();
      next();
    });
  }

  // ---------- captions ----------

  private caption(id: string, role: Caption['role'], text: string, final: boolean) {
    const caps = useVoice.getState().captions;
    const i = caps.findIndex((c) => c.id === id);
    const next = { id, role, text, final };
    setV({ captions: i < 0 ? [...caps, next].slice(-200) : caps.map((c, j) => (j === i ? next : c)) });
  }

  private dropCaption(id: string) {
    setV({ captions: useVoice.getState().captions.filter((c) => c.id !== id) });
  }

  private bot() {
    return useStore.getState().bots.find((b) => b.id === this.botId);
  }

  // ---------- teardown ----------

  end(error?: string) {
    if (this.ended) return;
    this.ended = true;
    try { speechSynthesis.cancel(); } catch { /* ignore */ }
    this.unsub?.();
    if (this.replyTimer) clearTimeout(this.replyTimer);
    this.mic?.stop();
    void this.ctx.close().catch(() => {});
    if (error) {
      setV({ status: 'error', error, speaking: false, listening: false, thinking: false, working: [] });
      setTimeout(() => { if (useVoice.getState().status === 'error' && useVoice.getState().botId === this.botId) setV({ status: 'idle', botId: null, error: null }); }, 6000);
    } else {
      setV({ status: 'idle', botId: null, callId: null, speaking: false, listening: false, thinking: false, working: [], startedAt: null });
    }
  }
}

/** 24 kHz mic audio down to 16 kHz (plenty for speech, and a third smaller to upload). */
function to16k(pcm: Int16Array): Int16Array {
  const ratio = RATE / 16000;
  const out = new Int16Array(Math.floor(pcm.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const x = i * ratio;
    const j = Math.floor(x);
    const f = x - j;
    out[i] = Math.round(pcm[j] * (1 - f) + (pcm[j + 1] ?? pcm[j]) * f);
  }
  return out;
}

/** Plain, speakable text: no markdown, links or code, and not too long. */
export function forSpeech(md: string): string {
  let t = md
    .replace(/```[\s\S]*?```/g, ' (code is in the chat) ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, 'the link in the chat')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\|.*\|\s*$/gm, '')
    .replace(/[*_~>#|]/g, '')
    .replace(/\n{2,}/g, '.\n')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length > MAX_SPOKEN_CHARS) {
    const cut = t.slice(0, MAX_SPOKEN_CHARS);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    t = `${end > 200 ? cut.slice(0, end + 1) : cut}… The rest is in the chat.`;
  }
  return t;
}

/** The PC's best voice for the Bot's language: Microsoft "Natural" voices first, then any local one. */
function pickVoice(language?: string): Promise<SpeechSynthesisVoice | null> {
  const choose = () => {
    const voices = speechSynthesis.getVoices();
    if (!voices.length) return null;
    const want = (language && language !== 'auto' ? language : navigator.language || 'en').toLowerCase().slice(0, 2);
    const inLang = voices.filter((v) => v.lang.toLowerCase().startsWith(want));
    const pool = inLang.length ? inLang : voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const rank = (v: SpeechSynthesisVoice) => (/natural/i.test(v.name) ? 0 : /online/i.test(v.name) ? 1 : v.localService ? 2 : 3);
    return [...(pool.length ? pool : voices)].sort((a, b) => rank(a) - rank(b))[0] ?? null;
  };
  const now = choose();
  if (now) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => { speechSynthesis.removeEventListener('voiceschanged', done); resolve(choose()); };
    speechSynthesis.addEventListener('voiceschanged', done);
    setTimeout(done, 1500);
  });
}
