import { db, now } from '../db.js';
import { newId } from '../lib/ids.js';
import { appendHistory, appendRow, emitBot, getBotRow, setLive, updateRow } from '../store.js';
import type { MessageBody, ToolCallBody } from '../types.js';
import type { Trigger } from './loop.js';

// Demo mode: with no ANTHROPIC_API_KEY, Bots answer with simulated replies through the same rows,
// live state and tool steps as the real runtime, so the product can be tried end to end.

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function step(botId: string, name: string, label: string, kind: 'searching_web' | 'reading_web' | 'remembering') {
  setLive(botId, { activity: { kind, since: now() } });
  const row = appendRow(botId, 'tool-call', { type: 'tool-call', callId: newId('demo'), name, label, status: 'running' });
  await sleep(700);
  updateRow(botId, row.seq, { ...(row.body as ToolCallBody), status: 'done' });
}

async function stream(botId: string, text: string) {
  const full = `${text}\n\n*Demo reply. Add your Claude key in Settings → Keys for real answers.*`;
  const words = full.match(/\S+\s*/g) ?? [full];
  let acc = '';
  let seq: number | null = null;
  setLive(botId, { activity: { kind: 'working', since: now() } });
  for (let i = 0; i < words.length; i += 2) {
    acc += words.slice(i, i + 2).join('');
    const b: MessageBody = { type: 'message', role: 'assistant', text: acc, streaming: true };
    if (seq === null) seq = appendRow(botId, 'message', b).seq;
    else if (i % 8 === 0) updateRow(botId, seq, b);
    await sleep(28);
  }
  updateRow(botId, seq!, { type: 'message', role: 'assistant', text: full, streaming: false });
  db.prepare('UPDATE bots SET unread = unread + 1 WHERE id=?').run(botId);
  appendHistory(botId, [{ role: 'assistant', content: full }]);
}

export async function runDemoTurn(botId: string, trigger: Trigger) {
  const bot = getBotRow(botId);
  if (!bot || trigger.type === 'resume' || trigger.type === 'ultracode') return;
  setLive(botId, { isRunning: true, activity: { kind: 'thinking', since: now() }, awaiting: null, startedAt: now() });
  try {
    const text = trigger.type === 'routine' ? trigger.prompt : trigger.text;
    appendHistory(botId, [{ role: 'user', content: text }]);
    await sleep(500);
    const remember = /^remember\b[:,]?\s*(.+)/i.exec(text);
    if (remember) {
      await step(botId, 'remember', 'Saving to memory', 'remembering');
      db.prepare("INSERT INTO memories(id,bot_id,text,created_at,source) VALUES (?,?,?,?,'chat')").run(newId('mem'), botId, remember[1], now());
      return await stream(botId, `Got it. I'll remember that: **${remember[1]}**.`);
    }
    if (/\?|research|find|look up|compare|latest|news|price|competitor/i.test(text)) {
      await step(botId, 'web_search', 'Searching the web', 'searching_web');
      await step(botId, 'web_fetch', 'Reading a page', 'reading_web');
      return await stream(
        botId,
        `Here's a quick brief on **${text.replace(/\?$/, '')}**.\n\n| Option | Why it matters | Confidence |\n|---|---|---|\n| First lead | Strong fit with what you described | High |\n| Second lead | Growing fast, worth watching | Medium |\n| Third lead | Interesting, but early | Low |\n\n**My take:** start with the first lead. Want a one-page write-up?`,
      );
    }
    await stream(
      botId,
      `On it. As ${bot.name}${bot.label ? `, your ${bot.label}` : ''}, here's how I'd handle that:\n\n- I'll take it from start to finish and come back with finished work.\n- If I hit a decision that's yours to make, I'll check in first.\n- I'll remember your preferences so you don't have to repeat them.`,
    );
  } finally {
    setLive(botId, { isRunning: false, activity: null, awaiting: null, startedAt: null });
    emitBot(botId);
  }
}
