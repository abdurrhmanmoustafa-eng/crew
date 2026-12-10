import OpenAI from 'openai';
import { env, features } from '../env.js';
import { customClient, customModels } from './custom.js';
import type { Tier } from './claude.js';

/**
 * Google Gemini as a budget model provider, through Google's OpenAI-compatible endpoint.
 * Crew stores conversations in Claude's message format; this module converts to Gemini's
 * (OpenAI chat) format for each call and converts replies back, so the rest of the runtime
 * (tools, approvals, memory, rows) works unchanged.
 */

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/';
// Gemini has no separate top model here, so Max uses the same model as Power.
const FALLBACK: Record<Tier, string> = { simple: 'gemini-2.5-flash-lite', complex: 'gemini-2.5-flash', max: 'gemini-2.5-flash' };

let client: OpenAI | null = null;
export function gemini(): OpenAI | null {
  if (!env.geminiKey) return null;
  return (client ??= new OpenAI({ apiKey: env.geminiKey, baseURL: BASE_URL, timeout: 300_000, maxRetries: 2 }));
}

// ---------- model choice ----------

/** The OpenAI-style client for chat: the custom provider when it's active, otherwise Gemini. */
export function chatClient(): OpenAI | null {
  return features.provider === 'custom' ? customClient() : gemini();
}
/** Efficient / Power / Max models of the active OpenAI-style provider. */
export function chatModels(): Promise<Record<Tier, string>> {
  return features.provider === 'custom' ? customModels() : geminiModels();
}

let picked: Promise<Record<Tier, string>> | null = null;

/** Pick the newest available Flash (complex) and Flash-Lite (simple) models for this key. */
export function geminiModels(): Promise<Record<Tier, string>> {
  return (picked ??= (async () => {
    const out = { ...FALLBACK };
    try {
      const list = await gemini()!.models.list();
      const ids = list.data.map((m) => m.id.replace(/^models\//, ''));
      const version = (id: string) => Number(/gemini-(\d+(?:\.\d+)?)/.exec(id)?.[1] ?? 0);
      const stable = (id: string) => !/preview|exp|image|tts|audio|live|thinking|embedding|vision/.test(id);
      const flash = ids.filter((id) => /^gemini-[\d.]+-flash$/.test(id) && stable(id)).sort((a, b) => version(b) - version(a));
      const lite = ids.filter((id) => /^gemini-[\d.]+-flash-lite$/.test(id) && stable(id)).sort((a, b) => version(b) - version(a));
      if (flash[0]) out.complex = flash[0];
      if (lite[0]) out.simple = lite[0];
      else if (flash[0]) out.simple = flash[0];
    } catch (e) {
      console.warn('[gemini] could not list models, using defaults:', (e as Error).message);
    }
    if (env.geminiComplexModel) out.complex = env.geminiComplexModel;
    if (env.geminiSimpleModel) out.simple = env.geminiSimpleModel;
    out.max = out.complex;
    console.log(`[gemini] models: ${out.simple} (quick) + ${out.complex} (harder work)`);
    return out;
  })());
}

/** Free-tier friendly routing: a cheap heuristic instead of an extra model call. */
export function geminiTier(text: string): Tier {
  const t = text.trim();
  if (t.length > 280) return 'complex';
  if (/\b(research|find|look ?up|search|compare|latest|news|browse|website|open|plan|write|draft|analy[sz]e|summari[sz]e|schedule|routine|every|email|slack|calendar|code|report|spreadsheet|bot)\b/i.test(t)) return 'complex';
  return 'simple';
}

// ---------- format conversion (Claude message format -> OpenAI chat) ----------

type ChatMsg = OpenAI.Chat.Completions.ChatCompletionMessageParam;

/** Field on a stored tool_use block holding Gemini's thought signature (stripped before any Claude call). */
export const SIG = '_gemini_sig';
const SKIP_SIG = 'skip_thought_signature_validator';

/** Find a thought signature wherever Google's OpenAI-compatible layer put it on a tool call delta. */
function sigOf(x: any): string | undefined {
  const s = x?.extra_content?.google?.thought_signature ?? x?.function?.extra_content?.google?.thought_signature ?? x?.thought_signature;
  return typeof s === 'string' && s ? s : undefined;
}

function blockText(b: any): string {
  if (b?.type === 'text') return String(b.text ?? '');
  if (b?.type === 'document') {
    if (b.source?.type === 'text') return `<document name="${b.title ?? 'file'}">\n${b.source.data}\n</document>`;
    return `[Attached document "${b.title ?? 'file'}" (PDF) isn't readable in this mode.]`;
  }
  return '';
}

const imagePart = (b: any) => {
  const src = b?.source;
  if (src?.type === 'base64') return { type: 'image_url' as const, image_url: { url: `data:${src.media_type};base64,${src.data}` } };
  if (src?.type === 'url') return { type: 'image_url' as const, image_url: { url: src.url } };
  return null;
};

export function toChatMessages(system: string, history: any[]): ChatMsg[] {
  const out: ChatMsg[] = [{ role: 'system', content: system }];
  for (const m of history) {
    if (typeof m.content === 'string') {
      out.push({ role: m.role, content: m.content } as ChatMsg);
      continue;
    }
    const blocks: any[] = Array.isArray(m.content) ? m.content : [];
    if (m.role === 'assistant') {
      const text = blocks.map(blockText).filter(Boolean).join('');
      const uses = blocks.filter((b) => b?.type === 'tool_use');
      // Gemini's thinking models sign their function calls and require the signature back
      // (on the first call of each step). Older history without one gets Google's documented bypass value.
      const anySig = uses.some((b) => b[SIG]);
      const calls = uses.map((b, i) => {
        // Signatures are Google-only; other providers may reject unknown fields.
        const sig = features.provider !== 'gemini' ? undefined : b[SIG] ?? (i === 0 && !anySig ? SKIP_SIG : undefined);
        return {
          id: b.id,
          type: 'function' as const,
          function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) },
          ...(sig ? { extra_content: { google: { thought_signature: sig } } } : {}),
        };
      });
      if (!text && !calls.length) continue;
      out.push({ role: 'assistant', content: text || null, ...(calls.length ? { tool_calls: calls } : {}) } as ChatMsg);
      continue;
    }
    // user: tool results become `tool` messages (images from them follow as a user message)
    const pendingImages: any[] = [];
    const parts: any[] = [];
    for (const b of blocks) {
      if (b?.type === 'tool_result') {
        const content = b.content;
        let text = '';
        if (typeof content === 'string') text = content;
        else if (Array.isArray(content)) {
          for (const c of content) {
            if (c?.type === 'image') {
              const p = imagePart(c);
              if (p) pendingImages.push(p);
            } else text += blockText(c);
          }
        }
        out.push({ role: 'tool', tool_call_id: b.tool_use_id, content: (b.is_error ? '[error] ' : '') + (text || '(no output)') });
      } else if (b?.type === 'image') {
        const p = imagePart(b);
        if (p) parts.push(p);
      } else {
        const t = blockText(b);
        if (t) parts.push({ type: 'text', text: t });
      }
    }
    if (pendingImages.length) out.push({ role: 'user', content: [{ type: 'text', text: 'Screenshot from the last tool call:' }, ...pendingImages] });
    if (parts.length) out.push({ role: 'user', content: parts.length === 1 && parts[0].type === 'text' ? parts[0].text : parts });
  }
  return out;
}

/** Tool definitions in OpenAI function format (accepts Crew's own or Composio's). */
export function toChatTools(tools: any[]): OpenAI.Chat.Completions.ChatCompletionTool[] {
  const seen = new Set<string>();
  const out: OpenAI.Chat.Completions.ChatCompletionTool[] = [];
  for (const t of tools) {
    const fn = t?.type === 'function' && t.function ? t.function : t;
    const name = String(fn?.name ?? '');
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const parameters = fn.parameters && typeof fn.parameters === 'object' ? { ...fn.parameters } : { type: 'object', properties: {} };
    delete (parameters as any).additionalProperties; // Gemini rejects some JSON Schema keywords
    out.push({ type: 'function', function: { name, description: String(fn.description ?? '').slice(0, 1024), parameters } });
  }
  return out;
}

// ---------- calls ----------

export type GeminiResult = {
  content: any[]; // Claude-format blocks (text + tool_use) for storage
  stop_reason: 'end_turn' | 'tool_use' | 'max_tokens' | 'refusal';
  model: string;
  usage: { input_tokens: number; output_tokens: number };
};

/** One streamed model call. `onText` receives text deltas as they arrive. */
export async function geminiTurn(opts: {
  tier: Tier;
  /** A specific model picked for this Bot (overrides the tier). */
  model?: string;
  system: string;
  history: any[];
  tools: any[];
  signal: AbortSignal;
  onText: (delta: string) => void;
}): Promise<GeminiResult> {
  const models = await chatModels();
  const model = opts.model || models[opts.tier];
  const tools = toChatTools(opts.tools);
  const stream = await chatClient()!.chat.completions.create(
    {
      model,
      messages: toChatMessages(opts.system, opts.history),
      ...(tools.length ? { tools, tool_choice: 'auto' as const } : {}),
      stream: true,
      stream_options: { include_usage: true },
      max_tokens: 16000,
    },
    { signal: opts.signal },
  );

  let text = '';
  let finish: string | null = null;
  let usage = { input_tokens: 0, output_tokens: 0 };
  const calls = new Map<number, { id: string; name: string; args: string; sig?: string }>();
  for await (const chunk of stream) {
    if (chunk.usage) usage = { input_tokens: chunk.usage.prompt_tokens ?? 0, output_tokens: chunk.usage.completion_tokens ?? 0 };
    const choice = chunk.choices?.[0];
    if (!choice) continue;
    if (choice.finish_reason) finish = choice.finish_reason;
    const d = choice.delta;
    if (d?.content) {
      text += d.content;
      opts.onText(d.content);
    }
    for (const tc of d?.tool_calls ?? []) {
      const i = tc.index ?? calls.size;
      const cur = calls.get(i) ?? { id: '', name: '', args: '' };
      if (tc.id) cur.id = tc.id;
      if (tc.function?.name) cur.name += tc.function.name;
      if (tc.function?.arguments) cur.args += tc.function.arguments;
      const sig = sigOf(tc);
      if (sig) cur.sig = sig;
      calls.set(i, cur);
    }
  }

  const content: any[] = [];
  if (text) content.push({ type: 'text', text });
  for (const c of calls.values()) {
    let input: unknown = {};
    try {
      input = c.args ? JSON.parse(c.args) : {};
    } catch {
      input = {};
    }
    content.push({ type: 'tool_use', id: c.id || `call_${Math.random().toString(36).slice(2, 10)}`, name: c.name, input, ...(c.sig ? { [SIG]: c.sig } : {}) });
  }
  const stop_reason =
    calls.size > 0 ? 'tool_use' : finish === 'length' ? 'max_tokens' : finish === 'content_filter' ? 'refusal' : 'end_turn';
  return { content, stop_reason, model, usage };
}

/** Speech to text with Gemini (free voice mode). `wav` is base64 WAV audio. Returns '' for silence. */
export async function geminiTranscribe(wav: string, language?: string): Promise<{ text: string; model: string; usage: { input_tokens: number; output_tokens: number } }> {
  const models = await geminiModels();
  const model = models.simple;
  const ask = (fast: boolean) => gemini()!.chat.completions.create({
    model,
    // Transcription needs no reasoning; minimal thinking is noticeably faster.
    ...(fast ? { reasoning_effort: 'minimal' as any } : {}),
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `Transcribe this voice message word for word${language && language !== 'auto' ? ` (language: ${language})` : ''}. Reply with only the transcript, no quotes or notes. If there is no speech, reply with nothing.`,
          },
          { type: 'input_audio', input_audio: { data: wav, format: 'wav' } },
        ] as any,
      },
    ],
    max_tokens: 1024,
  });
  let res;
  try {
    res = await ask(true);
  } catch (e) {
    // Older models don't accept that setting; ask again without it.
    if (!(e instanceof OpenAI.APIError && e.status === 400)) throw e;
    res = await ask(false);
  }
  const text = (res.choices[0]?.message?.content ?? '').trim();
  return {
    text: /^\(?(no speech|silence|nothing)\)?\.?$/i.test(text) ? '' : text,
    model,
    usage: { input_tokens: res.usage?.prompt_tokens ?? 0, output_tokens: res.usage?.completion_tokens ?? 0 },
  };
}

/**
 * Speech to text for any audio a phone records (m4a/aac/mp3/ogg/webm/wav), via Gemini's native API,
 * which accepts more audio formats than the OpenAI-compatible one.
 */
export async function geminiTranscribeAudio(data: string, mime: string, language?: string) {
  if (/wav/i.test(mime)) return geminiTranscribe(data, language);
  const models = await geminiModels();
  const model = models.simple;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.geminiKey },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: `Transcribe this voice message word for word${language && language !== 'auto' ? ` (language: ${language})` : ''}. Reply with only the transcript, no quotes or notes. If there is no speech, reply with nothing.` },
            { inline_data: { mime_type: mime.split(';')[0], data } },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j?.error?.message ?? `Gemini ${r.status}`), { status: r.status });
  const text = String(j?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('') ?? '').trim();
  return {
    text: /^\(?(no speech|silence|nothing)\)?\.?$/i.test(text) ? '' : text,
    model,
    usage: { input_tokens: j?.usageMetadata?.promptTokenCount ?? 0, output_tokens: j?.usageMetadata?.candidatesTokenCount ?? 0 },
  };
}

// ---------- natural voices (text to speech) ----------

/** Gemini's built-in voices that sound good for a friendly teammate. Bots are spread across them. */
export const GEMINI_VOICES = ['Kore', 'Puck', 'Aoede', 'Charon', 'Leda', 'Fenrir', 'Zephyr', 'Orus', 'Achird', 'Sulafat', 'Despina', 'Algieba'] as const;

let ttsModel: Promise<string> | null = null;
/** The fastest available speech model (newest "flash-lite-tts", then "flash-tts"). GEMINI_TTS_MODEL overrides. */
function pickTtsModel(): Promise<string> {
  return (ttsModel ??= (async () => {
    if (process.env.GEMINI_TTS_MODEL) return process.env.GEMINI_TTS_MODEL;
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=300', { headers: { 'x-goog-api-key': env.geminiKey }, signal: AbortSignal.timeout(10_000) });
      const ids: string[] = ((await r.json())?.models ?? []).map((m: any) => String(m.name).replace(/^models\//, '')).filter((id: string) => /tts/.test(id));
      const version = (id: string) => Number(/gemini-(\d+(?:\.\d+)?)/.exec(id)?.[1] ?? 0);
      const best = (re: RegExp) => ids.filter((id) => re.test(id) && !/pro/.test(id)).sort((a, b) => version(b) - version(a) || Number(/preview/.test(a)) - Number(/preview/.test(b)))[0];
      return best(/flash-lite-tts/) ?? best(/flash.*tts/) ?? 'gemini-2.5-flash-preview-tts';
    } catch {
      return 'gemini-2.5-flash-preview-tts';
    }
  })());
}

/** Speak text in a natural voice. Returns WAV audio. */
export async function geminiSpeak(text: string, voice: string): Promise<{ wav: Buffer; model: string; usage: { input_tokens: number; output_tokens: number } }> {
  const model = await pickTtsModel();
  const voiceName = (GEMINI_VOICES as readonly string[]).includes(voice) ? voice : 'Kore';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.geminiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `Say this in a warm, natural, conversational way, like a helpful teammate on a phone call: ${text}` }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } },
    }),
    signal: AbortSignal.timeout(45_000),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j?.error?.message ?? `Gemini ${r.status}`), { status: r.status });
  const part = j?.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData?.data);
  if (!part) throw new Error('No audio came back');
  let audio = Buffer.from(part.inlineData.data, 'base64');
  // Raw 16-bit PCM (audio/L16) needs a WAV header; WAV passes through.
  if (audio.subarray(0, 4).toString('latin1') !== 'RIFF') {
    const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType ?? '')?.[1] ?? 24000);
    const h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + audio.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
    h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28);
    h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(audio.length, 40);
    audio = Buffer.concat([h, audio]);
  }
  return { wav: audio, model, usage: { input_tokens: j?.usageMetadata?.promptTokenCount ?? 0, output_tokens: j?.usageMetadata?.candidatesTokenCount ?? 0 } };
}

/** Each Bot's natural voice: its saved choice if it's a Gemini voice, otherwise one picked from its id. */
export function voiceForBot(botId: string, saved?: string | null): string {
  if (saved && (GEMINI_VOICES as readonly string[]).includes(saved)) return saved;
  let h = 0;
  for (const ch of botId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return GEMINI_VOICES[h % GEMINI_VOICES.length];
}

/** A single non-streamed call that returns text (memory summaries) or JSON (memory extraction). */
export async function geminiComplete(opts: { system: string; user: string; tier?: Tier; json?: boolean }): Promise<{ text: string; model: string; usage: { input_tokens: number; output_tokens: number } }> {
  const models = await chatModels();
  const model = models[opts.tier ?? 'simple'];
  const res = await chatClient()!.chat.completions.create({
    model,
    messages: [
      { role: 'system', content: opts.system },
      { role: 'user', content: opts.user },
    ],
    ...(opts.json ? { response_format: { type: 'json_object' as const } } : {}),
    max_tokens: 4096,
  });
  return {
    text: res.choices[0]?.message?.content ?? '',
    model,
    usage: { input_tokens: res.usage?.prompt_tokens ?? 0, output_tokens: res.usage?.completion_tokens ?? 0 },
  };
}
