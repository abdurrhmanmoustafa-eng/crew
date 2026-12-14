import Anthropic from '@anthropic-ai/sdk';
import { db, now } from '../db.js';
import { newId } from '../lib/ids.js';
import { hub } from '../lib/hub.js';
import { appendHistory, appendRow, emitBot, getBotRow, getRow, loadHistory, setLive, updateRow } from '../store.js';
import type { MessageBody, ToolCallBody } from '../types.js';
import { composioTools, toolkitInfo } from '../composio.js';
import { systemPrompt } from './prompt.js';
import { repairHistory, forClaude } from './history.js';
import { aiBlockedReason } from '../plans.js';
import { maybeCompact, noteUsage } from './memory.js';
import { activityFor, functionSchemas, humanizeSlug, policyFor, runComposioTool, toolMap, type ToolCtx, type ToolResult } from './tools.js';
import { MODE_TIER, MODELS, chooseTier, claude, recordUsage, toClaudeTools, toToolResultContent, type ModelMode, type Tier } from './claude.js';
import { runDemoTurn } from './demo.js';
import { geminiTier, geminiTurn } from './gemini.js';
import OpenAI from 'openai';
import { ULTRA_NUDGE, isUltra, stopUltra, ultraUntil } from './ultracode.js';
import { features } from '../env.js';

// Bot runtime on Claude (Haiku for quick work, Sonnet for harder work).
// Queue, approvals and rows design from grokbot-clone (MIT, © 2026 Nick Vasilescu).

export type Trigger =
  | { type: 'user'; text: string; files?: Attachment[] }
  | { type: 'routine'; routineId: string; name: string; prompt: string }
  | { type: 'bot'; fromBotId: string; fromName: string; text: string; depth: number }
  | { type: 'system'; text: string }
  /** Ultracode keeps working: continue where it left off, with an optional nudge. */
  | { type: 'ultracode'; nudge?: string }
  | { type: 'resume' };

interface PendingState {
  /** tool_use blocks still to process, in order. */
  calls: { id: string; name: string; input: any; rowSeq: number }[];
  /** tool_result blocks already produced for this batch. */
  results: any[];
  approvalId: string;
  depth: number;
  tier: Tier;
  endTurn?: boolean;
}

const MAX_STEPS = 60;
/** Ultracode works in chunks of this many steps, so messages from the user get a turn in between. */
const ULTRA_CHUNK = 40;
const CODE_TOOLS = /^(code_|ultracode_done$)/;
/** Ultracode bookkeeping: a continuation already queued, nudges without progress, errors in a row. */
const ultraState = new Map<string, { queued: boolean; nudges: number; errors: number }>();
const uState = (botId: string) => { let st = ultraState.get(botId); if (!st) ultraState.set(botId, (st = { queued: false, nudges: 0, errors: 0 })); return st; };
function continueUltra(botId: string, nudge?: string, delayMs = 0) {
  const st = uState(botId);
  if (st.queued) return;
  st.queued = true;
  setTimeout(() => enqueue(botId, { type: 'ultracode', nudge }), delayMs);
}
/** Tools that need the Orgo computer; hidden when it isn't configured. */
const COMPUTER_TOOLS = /^(computer_|open_browser$|shell$|save_file$)/;
const KEEP_IMAGES = 3;

// ---------- per-bot serial queue ----------

const queues = new Map<string, Promise<void>>();
const aborts = new Map<string, AbortController>();

export function enqueue(botId: string, trigger: Trigger) {
  const prev = queues.get(botId) ?? Promise.resolve();
  const next = prev.then(() => runTurn(botId, trigger)).catch((e) => console.error('[agent] turn failed', botId, e));
  queues.set(botId, next);
  next.finally(() => { if (queues.get(botId) === next) queues.delete(botId); });
}

export function interrupt(botId: string) {
  aborts.get(botId)?.abort();
}

/** Run a job in the bot's serial queue, after any running turn (e.g. a manual compaction). */
export function runInBotQueue<T>(botId: string, job: () => Promise<T>): Promise<T> {
  const prev = queues.get(botId) ?? Promise.resolve();
  const result = prev.then(job);
  const next = result.then(() => {}, () => {});
  queues.set(botId, next);
  next.finally(() => { if (queues.get(botId) === next) queues.delete(botId); });
  return result;
}

export const isBotBusy = (botId: string) => queues.has(botId);

function enqueueBotMessage(fromBotId: string, toBotId: string, text: string, depth: number) {
  const from = getBotRow(fromBotId);
  appendRow(toBotId, 'message', { type: 'message', role: 'user', text, from: { kind: 'bot', id: fromBotId, name: from.name } });
  enqueue(toBotId, { type: 'bot', fromBotId, fromName: from.name, text, depth });
}

// ---------- history helpers ----------

/** Keep only the most recent images inline; older ones become a short caption. */
function pruneImages(items: any[]): any[] {
  let seen = 0;
  const out = [...items];
  const hasImg = (blocks: any[]) =>
    blocks.some((c) => c?.type === 'image' || (c?.type === 'tool_result' && Array.isArray(c.content) && c.content.some((x: any) => x?.type === 'image')));
  const strip = (c: any): any =>
    c?.type === 'image' ? { type: 'text', text: '[older screenshot omitted]' } : c?.type === 'tool_result' && Array.isArray(c.content) ? { ...c, content: c.content.map(strip) } : c;
  for (let i = out.length - 1; i >= 0; i--) {
    const m = out[i];
    if (!Array.isArray(m?.content) || !hasImg(m.content)) continue;
    if (++seen > KEEP_IMAGES) out[i] = { ...m, content: m.content.map(strip) };
  }
  return out;
}

/** A file sent with a message, base64-encoded. */
export type Attachment = { name: string; mime: string; data: string };

/** A file as model input: images as images, PDFs as documents, text-like files as readable text. */
function fileBlock(f: Attachment): any {
  if (/^image\/(png|jpe?g|gif|webp)$/i.test(f.mime)) return { type: 'image', source: { type: 'base64', media_type: f.mime.toLowerCase().replace('jpg', 'jpeg'), data: f.data } };
  if (f.mime === 'application/pdf') return { type: 'document', title: f.name, source: { type: 'base64', media_type: 'application/pdf', data: f.data } };
  const text = Buffer.from(f.data, 'base64').toString('utf8').slice(0, 200_000);
  return { type: 'document', title: f.name, source: { type: 'text', media_type: 'text/plain', data: text } };
}

function triggerItem(t: Trigger): any | null {
  switch (t.type) {
    case 'user': return { role: 'user', content: t.files?.length ? [...t.files.map(fileBlock), { type: 'text', text: t.text }] : t.text };
    case 'routine': return { role: 'user', content: `[Routine "${t.name}" is running now. Do this:]\n${t.prompt}` };
    case 'bot': return { role: 'user', content: `[Message from ${t.fromName}, another Bot on the team. Reply to them with send_to_bot if they asked you something.]\n${t.text}` };
    case 'system': return { role: 'user', content: `[System notice] ${t.text}` };
    case 'ultracode': return t.nudge ? { role: 'user', content: `[Ultracode] ${t.nudge}` } : null;
    case 'resume': return null;
  }
}

// ---------- the turn ----------

async function runTurn(botId: string, trigger: Trigger) {
  const bot = getBotRow(botId);
  if (!bot) return;
  if (trigger.type === 'ultracode') {
    uState(botId).queued = false;
    if (!ultraUntil(botId)) return; // stopped meanwhile
  }
  // Ultracode time is up: switch it off and ask for a wrap-up instead.
  if (ultraUntil(botId) && !isUltra(botId)) {
    stopUltra(botId, 'Ultracode time limit reached.');
    if (trigger.type === 'ultracode') trigger = { type: 'system', text: 'Ultracode time is up. Stop working now and write a short summary for the user: what you built, where it is, how to run it, and what is left to do.' };
  }
  const ultra = isUltra(botId);
  const client = claude();
  // Gemini and custom providers both run through the OpenAI-style chat path.
  const useGemini = !client && (features.provider === 'gemini' || features.provider === 'custom');
  if (!client && !useGemini) return runDemoTurn(botId, trigger);

  const userId: string = bot.user_id;
  // Monthly AI allowance (cloud plans): stop before spending anything.
  const blocked = aiBlockedReason(userId);
  if (blocked) {
    if (trigger.type === 'user' || trigger.type === 'resume') appendRow(botId, 'notice', { type: 'notice', text: blocked, tone: 'warn' });
    return;
  }
  const ctrl = new AbortController();
  aborts.set(botId, ctrl);
  let depth = trigger.type === 'bot' ? trigger.depth : 0;
  const ctx: ToolCtx = { userId, botId, enqueueBotMessage, depth };
  setLive(botId, { isRunning: true, activity: { kind: 'thinking', since: now() }, awaiting: null, startedAt: now() });

  try {
    // A new message supersedes a pending approval: close that batch first.
    const pendingRow = db.prepare('SELECT state FROM pending_turns WHERE bot_id=?').get(botId) as any;
    if (pendingRow && trigger.type !== 'resume') finishPending(botId, JSON.parse(pendingRow.state) as PendingState);

    let tier: Tier = 'complex';
    // A specific model picked for this Bot ("model:<id>"), used on Gemini and custom providers.
    const pinned = typeof bot.model_mode === 'string' && bot.model_mode.startsWith('model:') ? bot.model_mode.slice(6) : undefined;
    if (trigger.type === 'resume') {
      if (!pendingRow) return;
      const st = JSON.parse(pendingRow.state) as PendingState;
      depth = st.depth;
      tier = st.tier ?? 'complex';
      const paused = await processCalls(ctx, st);
      if (paused || st.endTurn) return;
    } else {
      // A Bot set to Efficient, Power or Max always uses that model; Auto picks one per message.
      const mode = bot.model_mode as ModelMode | undefined;
      if (pinned) tier = 'complex';
      else if (ultra) tier = 'max'; // Ultracode uses the strongest model
      else if (mode && mode !== 'auto' && mode in MODE_TIER) tier = MODE_TIER[mode as Exclude<ModelMode, 'auto'>];
      else if (trigger.type === 'user') tier = client ? (await chooseTier(userId, botId, bot.label || bot.description, trigger.text)).tier : geminiTier(trigger.text);
      const item = triggerItem(trigger);
      if (item) appendHistory(botId, [item]);
    }

    // Our own tools; `fetch_url` stands in for Claude's server-side web tools when running on Gemini.
    const ownTools = functionSchemas().filter(
      (t) => (features.computer || features.local || !COMPUTER_TOOLS.test(t.name)) && (useGemini || t.name !== 'fetch_url') && (ultra || !CODE_TOOLS.test(t.name)),
    );
    const appTools = await composioTools(userId);
    const tools: Anthropic.Beta.BetaToolUnion[] = useGemini
      ? []
      : [
          ...toClaudeTools(ownTools),
          ...toClaudeTools(appTools),
          ...(tier !== 'simple'
            ? ([
                { type: 'web_search_20260209', name: 'web_search', max_uses: 5 },
                { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 5 },
              ] as Anthropic.Beta.BetaToolUnion[])
            : []),
        ];

    let endedBy: 'model' | 'limit' | 'other' = 'limit';
    const steps = ultra ? ULTRA_CHUNK : MAX_STEPS;
    for (let step = 0; step < steps; step++) {
      if (ctrl.signal.aborted) throw new Error('interrupted');
      const message = client
        ? await callModel(client, ctx, tier, tools, ctrl.signal)
        : await callGemini(ctx, tier, [...ownTools, ...appTools], ctrl.signal, pinned);
      appendHistory(botId, [{ role: 'assistant', content: message.content }]);

      if (message.stop_reason === 'pause_turn') continue; // a server tool is still working
      if (message.stop_reason === 'refusal') {
        appendRow(botId, 'notice', { type: 'notice', text: 'The model declined this request.', tone: 'warn' });
        endedBy = 'other';
        break;
      }
      if (message.stop_reason === 'max_tokens') {
        appendRow(botId, 'notice', { type: 'notice', text: 'The reply hit the length limit and was cut off.', tone: 'warn' });
        endedBy = ultra ? 'model' : 'other';
        break;
      }
      const calls = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
      if (message.stop_reason !== 'tool_use' || !calls.length) { endedBy = 'model'; break; }
      if (ultra) uState(botId).nudges = 0; // real progress

      const st: PendingState = {
        calls: calls.map((c) => {
          const act = activityFor(c.name);
          const row = appendRow(botId, 'tool-call', { type: 'tool-call', callId: c.id, name: c.name, label: act.label, status: 'running', args: c.input } satisfies ToolCallBody);
          return { id: c.id, name: c.name, input: c.input ?? {}, rowSeq: row.seq };
        }),
        results: [],
        approvalId: '',
        depth,
        tier,
      };
      const paused = await processCalls(ctx, st);
      if (paused || st.endTurn) { endedBy = 'other'; break; }
    }
    // Ultracode keeps going on its own until it's done, stopped, or out of time.
    if (ultra && isUltra(botId) && !ctrl.signal.aborted) {
      const u = uState(botId);
      u.errors = 0;
      if (endedBy === 'limit') continueUltra(botId);
      else if (endedBy === 'model') {
        if (++u.nudges <= 3) continueUltra(botId, ULTRA_NUDGE);
        else stopUltra(botId, 'Ultracode finished: the Bot stopped making progress.');
      }
    }
  } catch (e: any) {
    const aborted = ctrl.signal.aborted;
    appendRow(botId, 'notice', { type: 'notice', text: aborted ? 'Stopped.' : describeError(e), tone: aborted ? 'info' : 'error' });
    if (!aborted) console.error('[agent]', e);
    // Ultracode: a failed call (e.g. the AI provider is down) is retried a few times, a minute apart.
    if (!aborted && ultra && isUltra(botId)) {
      const u = uState(botId);
      if (++u.errors <= 5) continueUltra(botId, 'The last step failed because of an error (shown in the chat). Continue from where you left off.', 60_000);
      else stopUltra(botId, 'Ultracode paused: too many errors in a row. Send a message to continue.');
    }
  } finally {
    aborts.delete(botId);
    const stillPending = db.prepare('SELECT 1 FROM pending_turns WHERE bot_id=?').get(botId);
    if (!stillPending) setLive(botId, { isRunning: false, activity: null, awaiting: null, startedAt: null });
    emitBot(botId);
  }
}

/** Run tool calls in order. Returns true if the turn paused for approval. */
async function processCalls(ctx: ToolCtx, st: PendingState): Promise<boolean> {
  const { botId, userId } = ctx;
  while (st.calls.length) {
    const c = st.calls[0];
    const args = c.input ?? {};
    const row = getRow(botId, c.rowSeq);
    const body = (row?.body ?? {}) as ToolCallBody;

    const ap = st.approvalId ? (db.prepare('SELECT * FROM approvals WHERE id=?').get(st.approvalId) as any) : null;
    let decision = policyFor(userId, c.name, args, botId).decision;
    if (ap && ap.call_id === c.id) {
      if (ap.status === 'pending') return true;
      decision = ap.status === 'denied' ? 'block' : 'allow';
      st.approvalId = '';
    } else if (decision === 'ask') {
      const pol = policyFor(userId, c.name, args, botId);
      const approvalId = newId('apr');
      const tk = pol.toolkit ? await toolkitInfo(pol.toolkit) : undefined;
      const card = appendRow(botId, 'card', {
        type: 'card', card: 'approval', approvalId, title: `Allow ${getBotRow(botId).name} to ${pol.title.split(': ')[1] ?? pol.title}?`,
        detail: describeArgs(args), tool: pol.key, toolkit: pol.toolkit, toolkitName: tk?.name, logo: tk?.logo, args, status: 'pending',
      });
      db.prepare('INSERT INTO approvals(id,bot_id,row_seq,call_id,tool,status,created_at) VALUES (?,?,?,?,?,?,?)').run(approvalId, botId, card.seq, c.id, pol.key, 'pending', now());
      updateRow(botId, c.rowSeq, { ...body, status: 'awaiting-approval' });
      st.approvalId = approvalId;
      db.prepare('INSERT OR REPLACE INTO pending_turns(bot_id,state) VALUES (?,?)').run(botId, JSON.stringify(st));
      setLive(botId, { isRunning: false, activity: { kind: 'waiting_for_you', since: now() }, awaiting: { reason: humanizeSlug(pol.key), since: now() } });
      hub.emit(userId, { type: 'tasks', botId });
      return true;
    }

    let res: ToolResult;
    if (decision === 'block') {
      res = { output: 'The user declined this action. Do not retry it. Find another way, or tell the user what you could not do.', summary: 'Not allowed' };
      updateRow(botId, c.rowSeq, { ...body, status: 'denied', summary: 'Not allowed' });
    } else {
      const act = activityFor(c.name);
      const pol = policyFor(userId, c.name, args, botId);
      const detail = c.name === 'send_to_bot' ? String(args.bot_name ?? '') : !toolMap.has(c.name) && pol.toolkit ? (await toolkitInfo(pol.toolkit))?.name ?? pol.toolkit : undefined;
      setLive(botId, { isRunning: true, activity: { kind: c.name === 'send_to_bot' ? 'messaging_named' : act.kind, detail, since: now() }, awaiting: null });
      try {
        const impl = toolMap.get(c.name);
        res = impl ? await impl.impl(args, { ...ctx, depth: st.depth }) : await runComposioTool(ctx, c.name, args);
        updateRow(botId, c.rowSeq, { ...body, status: 'done', summary: res.summary });
      } catch (e: any) {
        res = { output: `Tool error: ${e?.message ?? e}` };
        updateRow(botId, c.rowSeq, { ...body, status: 'error', summary: String(e?.message ?? e).slice(0, 200) });
      }
    }
    st.results.push({
      type: 'tool_result',
      tool_use_id: c.id,
      content: toToolResultContent(res.output),
      ...(decision === 'block' || String(typeof res.output === 'string' ? res.output : '').startsWith('Tool error') ? { is_error: true } : {}),
    });
    if (res.endTurn) st.endTurn = true;
    st.calls.shift();
  }
  appendHistory(botId, [{ role: 'user', content: st.results }]);
  db.prepare('DELETE FROM pending_turns WHERE bot_id=?').run(botId);
  setLive(botId, { isRunning: true, activity: { kind: 'thinking', since: now() }, awaiting: null });
  return false;
}

/** When a new message arrives while an approval is pending, close the batch with skips. */
function finishPending(botId: string, st: PendingState) {
  if (st.approvalId) {
    const ap = db.prepare('SELECT * FROM approvals WHERE id=?').get(st.approvalId) as any;
    if (ap?.status === 'pending') {
      db.prepare("UPDATE approvals SET status='expired', resolved_at=? WHERE id=?").run(now(), ap.id);
      const card = getRow(botId, ap.row_seq);
      if (card && card.body.type === 'card' && card.body.card === 'approval') updateRow(botId, ap.row_seq, { ...card.body, status: 'expired' });
    }
  }
  for (const c of st.calls) {
    st.results.push({ type: 'tool_result', tool_use_id: c.id, is_error: true, content: 'Skipped: the user sent a new message before approving this. Do not retry unless they ask.' });
    const row = getRow(botId, c.rowSeq);
    if (row) updateRow(botId, c.rowSeq, { ...(row.body as ToolCallBody), status: 'denied', summary: 'Skipped' });
  }
  appendHistory(botId, [{ role: 'user', content: st.results }]);
  db.prepare('DELETE FROM pending_turns WHERE bot_id=?').run(botId);
}

// ---------- model call with streaming into a message row ----------

async function callModel(client: Anthropic, ctx: ToolCtx, tier: Tier, tools: Anthropic.Beta.BetaToolUnion[], signal: AbortSignal): Promise<Anthropic.Beta.BetaMessage> {
  const { botId, userId } = ctx;
  const bot = getBotRow(botId);
  const model = MODELS[tier];
  // Runs inside the bot's serial queue, so compaction can't race a turn.
  const history = await maybeCompact(botId, loadHistory(botId)).catch(() => loadHistory(botId));
  const messages = pruneImages(forClaude(repairHistory(history)));
  const effort = isUltra(botId) ? 'xhigh' : tier === 'simple' ? 'low' : (['low', 'medium', 'high', 'xhigh'].includes(bot.effort) ? bot.effort : 'medium');

  const params: any = {
    model,
    max_tokens: 32000,
    output_config: { effort },
    cache_control: { type: 'ephemeral' },
    system: await systemPrompt(userId, botId),
    tools,
    messages,
  };
  if (tier !== 'simple') {
    params.betas = ['server-side-fallback-2026-07-01'];
    params.fallbacks = 'default';
  }

  let msgSeq: number | null = null;
  let text = '';
  let lastFlush = 0;
  const serverRows = new Map<string, number>();
  const flush = (streaming: boolean) => {
    const b: MessageBody = { type: 'message', role: 'assistant', text, streaming };
    if (msgSeq === null) msgSeq = appendRow(botId, 'message', b).seq;
    else updateRow(botId, msgSeq, b);
    lastFlush = Date.now();
  };

  const consume = async (stream: ReturnType<typeof client.beta.messages.stream>) => {
  for await (const ev of stream) {
    if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') {
      text += ev.delta.text;
      if (msgSeq === null || Date.now() - lastFlush > 120) flush(true);
    } else if (ev.type === 'content_block_start') {
      const b = ev.content_block as any;
      if (b.type === 'server_tool_use') {
        const kind = b.name === 'web_fetch' ? 'reading_web' : 'searching_web';
        setLive(botId, { activity: { kind, since: now() } });
        const row = appendRow(botId, 'tool-call', { type: 'tool-call', callId: b.id, name: b.name, label: b.name === 'web_fetch' ? 'Reading a page' : 'Searching the web', status: 'running' });
        serverRows.set(b.id, row.seq);
      } else if (typeof b.type === 'string' && b.type.endsWith('_tool_result') && serverRows.has(b.tool_use_id)) {
        const seq = serverRows.get(b.tool_use_id)!;
        const row = getRow(botId, seq);
        if (row) updateRow(botId, seq, { ...(row.body as ToolCallBody), status: 'done' });
      } else if (b.type === 'text') {
        setLive(botId, { activity: { kind: 'working', since: now() } });
      }
    }
  }

  return stream.finalMessage();
  };

  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await consume(client.beta.messages.stream(params, { signal }));
  } catch (e: any) {
    // If an app tool's schema is rejected before any output, retry with only our own tools.
    if (e instanceof Anthropic.BadRequestError && !text && tools.length > functionSchemas().length + 2) {
      console.warn('[agent] 400 with app tools, retrying without:', e.message);
      params.tools = tools.filter((t: any) => toolMap.has(t.name) || String(t.type ?? '').startsWith('web_'));
      message = await consume(client.beta.messages.stream(params, { signal }));
    } else throw e;
  }
  if (text) {
    const citations = message.content
      .flatMap((c: any) => (c.type === 'text' ? c.citations ?? [] : []))
      .filter((c: any) => c.url)
      .map((c: any) => ({ url: c.url, title: c.title }));
    const uniq = [...new Map(citations.map((c: any) => [c.url, c])).values()] as { url: string; title?: string }[];
    const b: MessageBody = { type: 'message', role: 'assistant', text, streaming: false, citations: uniq.length ? uniq : undefined };
    if (msgSeq === null) msgSeq = appendRow(botId, 'message', b).seq;
    else updateRow(botId, msgSeq, b);
    db.prepare('UPDATE bots SET unread = unread + 1 WHERE id=?').run(botId);
  }
  for (const seq of serverRows.values()) {
    const row = getRow(botId, seq);
    if (row && (row.body as ToolCallBody).status === 'running') updateRow(botId, seq, { ...(row.body as ToolCallBody), status: 'done' });
  }
  recordUsage(userId, botId, message.model, message.usage);
  const u = message.usage;
  noteUsage(botId, u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), history.length);
  return message;
}

// ---------- Gemini model call (budget option) ----------

async function callGemini(ctx: ToolCtx, tier: Tier, rawTools: any[], signal: AbortSignal, model?: string): Promise<Anthropic.Beta.BetaMessage> {
  const { botId, userId } = ctx;
  const history = await maybeCompact(botId, loadHistory(botId)).catch(() => loadHistory(botId));
  const messages = pruneImages(repairHistory(history));

  let msgSeq: number | null = null;
  let text = '';
  let lastFlush = 0;
  const flush = (streaming: boolean) => {
    const b: MessageBody = { type: 'message', role: 'assistant', text, streaming };
    if (msgSeq === null) msgSeq = appendRow(botId, 'message', b).seq;
    else updateRow(botId, msgSeq, b);
    lastFlush = Date.now();
  };

  const system = await systemPrompt(userId, botId);
  const run = (t: Tier) =>
    geminiTurn({
      tier: t,
      model: t === tier ? model : undefined,
      system,
      history: messages,
      tools: rawTools,
      signal,
      onText: (delta) => {
        if (!text) setLive(botId, { activity: { kind: 'working', since: now() } });
        text += delta;
        if (msgSeq === null || Date.now() - lastFlush > 120) flush(true);
      },
    });
  // Busy or overloaded providers (429/5xx, dropped streams) are retried with growing waits, then once on
  // another model. Only while nothing has streamed yet, so a reply is never duplicated. Ultracode waits longer.
  const other: Tier = tier === 'simple' ? 'complex' : 'simple';
  const waits = isUltra(botId) ? [0, 3, 8, 20, 45, 90, 120] : [0, 3, 8, 20];
  const plan: { t: Tier; wait: number }[] = [...waits.map((w) => ({ t: tier, wait: w * 1000 })), { t: other, wait: 5000 }];
  let r: Awaited<ReturnType<typeof geminiTurn>> | null = null;
  for (let i = 0; i < plan.length; i++) {
    const { t, wait } = plan[i];
    if (wait) {
      setLive(botId, { activity: { kind: 'working', detail: 'AI provider busy, retrying', since: now() } });
      await new Promise((res) => setTimeout(res, wait));
    }
    if (signal.aborted) throw new Error('interrupted');
    try {
      r = await run(t);
      break;
    } catch (e) {
      if (!isTransient(e) || text || signal.aborted || i === plan.length - 1) throw e;
      console.warn(`[ai] ${(e as any).status ?? 'stream'} from the provider (${(e as Error).message.slice(0, 80)}), retry ${i + 1}/${plan.length - 1}`);
    }
  }
  if (!r) throw new Error('no reply from the AI provider');

  if (text) {
    flush(false);
    db.prepare('UPDATE bots SET unread = unread + 1 WHERE id=?').run(botId);
  }
  recordUsage(userId, botId, r.model, r.usage);
  noteUsage(botId, r.usage.input_tokens, history.length);
  return { content: r.content, stop_reason: r.stop_reason, model: r.model, usage: r.usage } as unknown as Anthropic.Beta.BetaMessage;
}

// ---------- misc ----------

function describeArgs(args: any): string {
  if (!args || typeof args !== 'object') return '';
  const inner = Array.isArray(args.tools) ? args.tools.map((t: any) => t.arguments ?? t.args ?? t) : [args];
  const flat = inner.map((a: any) => Object.entries(a ?? {}).filter(([, v]) => typeof v !== 'object' || v === null).slice(0, 6).map(([k, v]) => `${k}: ${String(v).slice(0, 160)}`).join('\n'));
  return flat.join('\n\n').slice(0, 1200);
}

/** Errors worth retrying: rate limits, overloaded or unavailable servers, dropped streams. */
function isTransient(e: unknown): boolean {
  if (!(e instanceof OpenAI.APIError)) return false;
  if (e.status === undefined) return /interrupt|terminated|socket|ECONNRESET|timed? ?out|temporar/i.test(e.message);
  return [408, 409, 425, 429, 500, 502, 503, 504, 520, 522, 524, 529].includes(e.status);
}

/** The name to blame in error messages: the provider actually in use. */
const providerName = () => (features.provider === 'custom' ? 'Your custom AI provider' : features.provider === 'gemini' ? 'Google Gemini' : 'The AI provider');

function describeError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "Your Claude (Anthropic) key isn't valid. Paste a new one in Settings → Keys.";
  if (e instanceof Anthropic.RateLimitError) return 'Rate limited by the AI provider. Try again shortly.';
  if (e instanceof Anthropic.APIError) return `AI provider error (${e.status}): ${e.message}`;
  if (e instanceof OpenAI.APIError) {
    const who = providerName();
    const msg = e.message.replace(/^\d{3}\s+/, '').slice(0, 200);
    const key = features.provider === 'custom' ? 'custom provider key' : 'Gemini key';
    if (e.status === 401 || e.status === 403 || /api key/i.test(e.message)) return `Your ${key} wasn't accepted. Paste a new one in Settings → Keys.`;
    if (e.status === 400) return `${who} couldn't handle that request: ${msg}`;
    if (e.status === 404) return `${who} doesn't have that model. Pick another one in the model menu.`;
    if (e.status === 429) return `${who} is rate limiting requests (too many at once). Crew retried a few times. Try again in a minute.`;
    if (isTransient(e)) return `${who} is busy or down right now (${msg}). Crew retried several times. This is on the provider's side: try again in a few minutes, or pick a different model.`;
    return `${who} returned an error${e.status ? ` (${e.status})` : ''}: ${msg}`;
  }
  return `Something went wrong: ${e instanceof Error ? e.message : String(e)}`;
}

/** Resolve an approval card from the UI. */
export function resolveApproval(userId: string, approvalId: string, decision: 'allow' | 'always' | 'deny') {
  const ap = db.prepare('SELECT a.*, b.user_id FROM approvals a JOIN bots b ON b.id=a.bot_id WHERE a.id=?').get(approvalId) as any;
  if (!ap || ap.user_id !== userId) throw new Error('not found');
  if (ap.status !== 'pending') return;
  const status = decision === 'deny' ? 'denied' : decision === 'always' ? 'always' : 'allowed';
  db.prepare('UPDATE approvals SET status=?, resolved_at=? WHERE id=?').run(status, now(), approvalId);
  if (decision === 'always') db.prepare("INSERT OR REPLACE INTO policies(user_id,tool,mode) VALUES (?,?,'always_allow')").run(userId, ap.tool);
  const card = getRow(ap.bot_id, ap.row_seq);
  if (card && card.body.type === 'card' && card.body.card === 'approval') updateRow(ap.bot_id, ap.row_seq, { ...card.body, status });
  enqueue(ap.bot_id, { type: 'resume' });
}
