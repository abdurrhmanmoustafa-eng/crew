import { db, now } from '../db.js';
import { newId } from '../lib/ids.js';
import { hub } from '../lib/hub.js';
import { orgo } from '../orgo.js';
import * as local from '../local-computer.js';
import { features } from '../env.js';
import { screenFor } from '../computer.js';
import { appendRow, getBotRow, listRoutines, toRoutine, describeCron } from '../store.js';
import { executeComposio, innerToolSlugs, isReadOnlySlug, toolkitInfo } from '../composio.js';
import { scheduleRoutine, unscheduleRoutine } from '../routines.js';
import { createEventRoutine, deleteEventTrigger, describeEvent, listTriggerTypes } from '../triggers.js';
import { setCheckins } from '../proactive.js';
import { createSubagent, deleteSubagent, listSubagents } from './subagents.js';
import { createRoom, postToRoom } from './rooms.js';
import type { ActivityKind } from '../types.js';
import { Cron } from 'croner';
import fs from 'node:fs';
import path from 'node:path';
import { dangerousCommand, isUltra, stopUltra } from './ultracode.js';

export interface ToolCtx {
  userId: string;
  botId: string;
  enqueueBotMessage: (fromBotId: string, toBotId: string, text: string, depth: number) => void;
  depth: number;
}

export interface ToolResult {
  /** Responses API function_call_output.output: string or content array (text + images). */
  output: string | any[];
  summary?: string;
  /** End the turn after this tool (e.g. a question was asked). */
  endTurn?: boolean;
}

type Impl = (args: any, ctx: ToolCtx) => Promise<ToolResult>;

interface ToolDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  activity: ActivityKind;
  label: string;
  impl: Impl;
}

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false });

/** Fetch a page and turn it into plain text with links kept as "text [url]" (search-result redirects decoded). */
async function fetchReadable(url: string): Promise<string> {
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000),
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36 Crew' },
  });
  const type = res.headers.get('content-type') ?? '';
  const body = (await res.text()).slice(0, 2_000_000);
  if (!res.ok) return `HTTP ${res.status} from ${url}`;
  if (!/html/i.test(type)) return body.slice(0, 20_000);
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(body)?.[1]?.trim() ?? '';
  const realUrl = (href: string) => {
    try {
      const u = new URL(href, url);
      return u.searchParams.get('uddg') ?? u.href; // DuckDuckGo result redirect
    } catch {
      return href;
    }
  };
  const text = body
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href, inner) => {
      const label = String(inner).replace(/<[^>]+>/g, '').trim();
      return label ? ` ${label} [${realUrl(href)}] ` : ' ';
    })
    .replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
  return `${title ? `Title: ${title}\n` : ''}URL: ${res.url}\n\n${text}`.slice(0, 20_000);
}

async function shot(ctx: ToolCtx, caption: string): Promise<ToolResult> {
  const { computerId, screenId } = await screenFor(ctx.userId, ctx.botId);
  await new Promise((r) => setTimeout(r, 700));
  const s = await orgo.screenshot(computerId, screenId);
  const mime = s.mime_type ?? 'image/png';
  const url = s.image.startsWith('data:') ? s.image : `data:${mime};base64,${s.image}`;
  return {
    output: [
      { type: 'input_text', text: `${caption} Screen is ${s.width}x${s.height}px.` },
      { type: 'input_image', image_url: url, detail: 'high' },
    ],
    summary: caption,
  };
}

async function onScreen<T>(ctx: ToolCtx, fn: (computerId: string, screenId: string) => Promise<T>) {
  const { computerId, screenId } = await screenFor(ctx.userId, ctx.botId);
  return fn(computerId, screenId);
}

function botByName(userId: string, name: string) {
  return db.prepare('SELECT * FROM bots WHERE user_id=? AND lower(name)=lower(?)').get(userId, name.trim()) as any;
}

export const TOOLS: ToolDef[] = [
  {
    name: 'computer_screenshot',
    description: "Take a screenshot of your own computer screen (a Linux desktop that only you use). Use this before acting on the screen.",
    parameters: obj({}),
    activity: 'on_its_computer',
    label: 'Looking at the screen',
    impl: async (_a, ctx) => shot(ctx, 'Current screen.'),
  },
  {
    name: 'computer_click',
    description: 'Click at pixel coordinates on your screen. Returns a fresh screenshot.',
    parameters: obj({ x: { type: 'integer' }, y: { type: 'integer' }, button: { type: 'string', enum: ['left', 'right', 'middle'] }, double: { type: 'boolean' } }, ['x', 'y']),
    activity: 'on_its_computer',
    label: 'Clicking on screen',
    impl: async (a, ctx) => {
      await onScreen(ctx, (c, s) => orgo.click(c, s, { x: a.x, y: a.y, button: a.button ?? 'left', double: !!a.double }));
      return shot(ctx, `Clicked (${a.x}, ${a.y}).`);
    },
  },
  {
    name: 'computer_type',
    description: 'Type text into the focused element on your screen. Returns a fresh screenshot.',
    parameters: obj({ text: { type: 'string' } }, ['text']),
    activity: 'on_its_computer',
    label: 'Typing',
    impl: async (a, ctx) => {
      const text = String(a.text);
      for (let i = 0; i < text.length; i += 1500) await onScreen(ctx, (c, s) => orgo.type(c, s, text.slice(i, i + 1500)));
      return shot(ctx, `Typed ${text.length} characters.`);
    },
  },
  {
    name: 'computer_key',
    description: 'Press a key or key combination using X11 keysym names joined by "+", e.g. "Return", "ctrl+l", "ctrl+shift+t", "BackSpace", "Escape", "Page_Down".',
    parameters: obj({ keys: { type: 'string' } }, ['keys']),
    activity: 'on_its_computer',
    label: 'Pressing keys',
    impl: async (a, ctx) => {
      const keys = String(a.keys).split('+').map((k) => (k.length === 1 ? k.toLowerCase() : k)).join('+');
      await onScreen(ctx, (c, s) => orgo.key(c, s, keys));
      return shot(ctx, `Pressed ${keys}.`);
    },
  },
  {
    name: 'computer_scroll',
    description: 'Scroll the mouse wheel at a position on your screen.',
    parameters: obj({ x: { type: 'integer' }, y: { type: 'integer' }, direction: { type: 'string', enum: ['up', 'down'] }, amount: { type: 'integer' } }, ['x', 'y', 'direction']),
    activity: 'on_its_computer',
    label: 'Scrolling',
    impl: async (a, ctx) => {
      await onScreen(ctx, (c, s) => orgo.scroll(c, s, { x: a.x, y: a.y, direction: a.direction, amount: a.amount ?? 3 }));
      return shot(ctx, `Scrolled ${a.direction}.`);
    },
  },
  {
    name: 'computer_drag',
    description: 'Drag with the left mouse button from one point to another on your screen.',
    parameters: obj({ start_x: { type: 'integer' }, start_y: { type: 'integer' }, end_x: { type: 'integer' }, end_y: { type: 'integer' } }, ['start_x', 'start_y', 'end_x', 'end_y']),
    activity: 'on_its_computer',
    label: 'Dragging',
    impl: async (a, ctx) => {
      await onScreen(ctx, (c, s) => orgo.drag(c, s, a));
      return shot(ctx, 'Dragged.');
    },
  },
  {
    name: 'open_browser',
    description: 'Open a URL in a Chrome window on your screen (your own logged-in browser profile persists between uses). Returns a screenshot.',
    parameters: obj({ url: { type: 'string' } }, ['url']),
    activity: 'browsing_web',
    label: 'Browsing a site',
    impl: async (a, ctx) => {
      const url = String(a.url).replace(/'/g, '%27');
      await onScreen(ctx, (c, s) => {
        const display = s === 'default' ? ':99' : `:${s.replace('screen-', '')}`;
        const profile = `/root/crew/profiles/${ctx.botId}`;
        // Reuse the bot's running Chrome if present (opens a new tab), else start one detached.
        return orgo.bash(
          c,
          s,
          `export DISPLAY=${display}; mkdir -p ${profile}; pgrep -f "user-data-dir=${profile}" >/dev/null || rm -f ${profile}/Singleton*; ` +
            `setsid nohup google-chrome --no-sandbox --no-first-run --no-default-browser-check --disable-dev-shm-usage --password-store=basic ` +
            `--user-data-dir=${profile} --start-maximized '${url}' >/tmp/chrome-${ctx.botId}.log 2>&1 < /dev/null & sleep 4; echo ok`,
          40,
        );
      });
      return shot(ctx, `Opened ${a.url}.`);
    },
  },
  {
    name: 'save_file',
    description: "Save a deliverable (report, notes, CSV, code, markdown) to your Library so the user can open and download it. Saved under /root/crew/files/<your id>/ on your computer.",
    parameters: obj({ filename: { type: 'string', description: 'e.g. briefing-2026-11-09.md' }, content: { type: 'string' } }, ['filename', 'content']),
    activity: 'drafting_file',
    label: 'Saving notes',
    impl: async (a, ctx) => {
      const name = String(a.filename).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'file.txt';
      const dir = `/root/crew/files/${ctx.botId}`;
      const b64 = Buffer.from(String(a.content), 'utf8').toString('base64');
      // Chunk the base64 so very large files don't exceed a single command's size.
      await onScreen(ctx, async (c, s) => {
        await orgo.bash(c, s, `mkdir -p ${dir} && : > ${dir}/${name}.b64`, 30);
        for (let i = 0; i < b64.length; i += 60000) await orgo.bash(c, s, `printf '%s' '${b64.slice(i, i + 60000)}' >> ${dir}/${name}.b64`, 30);
        return orgo.bash(c, s, `base64 -d ${dir}/${name}.b64 > ${dir}/${name} && rm ${dir}/${name}.b64 && wc -c ${dir}/${name}`, 30);
      });
      return { output: JSON.stringify({ ok: true, path: `${dir}/${name}` }), summary: `Saved ${name}` };
    },
  },
  {
    name: 'shell',
    description: 'Run a bash command on your own Linux computer (as root). Use for files, scripts, CLIs and quick data work. Output is truncated to 20k characters.',
    parameters: obj({ command: { type: 'string' }, timeout_seconds: { type: 'integer' } }, ['command']),
    activity: 'running_commands',
    label: 'Running commands',
    impl: async (a, ctx) => {
      const r = await onScreen(ctx, (c, s) => orgo.bash(c, s, String(a.command), Math.min(Math.max(a.timeout_seconds ?? 120, 1), 290)));
      const out = (r.output ?? '').slice(-20000);
      return { output: JSON.stringify({ exit_code: r.exit_code, output: out }), summary: `exit ${r.exit_code}` };
    },
  },
  {
    // Only offered when running on Gemini, which has no built-in web tools.
    name: 'fetch_url',
    description:
      'Fetch a web page and return its readable text and links. To search the web, fetch https://html.duckduckgo.com/html/?q=YOUR+QUERY and then fetch the most relevant results.',
    parameters: obj({ url: { type: 'string' } }, ['url']),
    activity: 'reading_web',
    label: 'Reading a page',
    impl: async (a) => {
      const url = /^https?:\/\//i.test(String(a.url)) ? String(a.url) : `https://${a.url}`;
      const text = await fetchReadable(url);
      return { output: text, summary: new URL(url).hostname };
    },
  },
  {
    name: 'remember',
    description: 'Save a durable memory about the user, their preferences, or your job, so you remember it in future conversations.',
    parameters: obj({ text: { type: 'string' } }, ['text']),
    activity: 'remembering',
    label: 'Saving notes',
    impl: async (a, ctx) => {
      db.prepare('INSERT INTO memories(id,bot_id,text,created_at) VALUES (?,?,?,?)').run(newId('mem'), ctx.botId, String(a.text), now());
      return { output: 'Saved to memory.', summary: 'Saved a memory' };
    },
  },
  {
    name: 'recall',
    description: 'Search your saved memories.',
    parameters: obj({ query: { type: 'string' } }, ['query']),
    activity: 'remembering',
    label: 'Searching memory',
    impl: async (a, ctx) => {
      const words = String(a.query).toLowerCase().split(/\W+/).filter((w) => w.length > 2);
      const all = db.prepare('SELECT text, created_at FROM memories WHERE bot_id=? ORDER BY created_at DESC').all(ctx.botId) as any[];
      const hits = all.filter((m) => !words.length || words.some((w) => m.text.toLowerCase().includes(w))).slice(0, 20);
      return { output: JSON.stringify(hits.map((h) => h.text)) };
    },
  },
  {
    name: 'create_routine',
    description: 'Create a recurring routine you will run on a schedule. `schedule` is a 5-field cron expression (minute hour day-of-month month day-of-week), e.g. "0 8 * * 1-5" for weekdays at 8:00. `prompt` is the instruction you will follow each time it runs.',
    parameters: obj({ name: { type: 'string' }, prompt: { type: 'string' }, schedule: { type: 'string' }, timezone: { type: 'string', description: 'IANA timezone, e.g. America/New_York' } }, ['name', 'prompt', 'schedule']),
    activity: 'working',
    label: 'Setting up a routine',
    impl: async (a, ctx) => {
      try { new Cron(a.schedule, { paused: true, timezone: a.timezone || 'UTC' }); } catch (e: any) { return { output: `Invalid schedule: ${e.message}` }; }
      const id = newId('rt');
      db.prepare('INSERT INTO routines(id,bot_id,name,prompt,schedule,timezone,enabled,created_at) VALUES (?,?,?,?,?,?,1,?)').run(id, ctx.botId, a.name, a.prompt, a.schedule, a.timezone || 'UTC', now());
      const r = toRoutine(db.prepare('SELECT * FROM routines WHERE id=?').get(id));
      scheduleRoutine(r);
      appendRow(ctx.botId, 'event', { type: 'event', event: 'routine-created', text: `Routine created: ${a.name} · ${describeCron(a.schedule)}`, ref: id });
      hub.emit(ctx.userId, { type: 'routines', botId: ctx.botId });
      return { output: JSON.stringify({ ok: true, routine: r }), summary: `Created routine ${a.name}` };
    },
  },
  {
    name: 'list_event_triggers',
    description: 'List the event triggers a connected app offers (e.g. new email, new Slack message, new GitHub PR), with each trigger\'s config fields. Use before create_event_routine.',
    parameters: obj({ toolkit: { type: 'string', description: 'Composio toolkit slug, e.g. gmail, slack, github, googlecalendar' } }, ['toolkit']),
    activity: 'connecting_service',
    label: 'Using a connected app',
    impl: async (a) => ({ output: JSON.stringify(await listTriggerTypes(String(a.toolkit).toLowerCase())) }),
  },
  {
    name: 'create_event_routine',
    description: 'Create a routine that runs whenever an event happens in a connected app (instead of on a schedule). `trigger_slug` comes from list_event_triggers; `config_json` is a JSON object string with that trigger\'s config fields (use "{}" if none). `prompt` is what you will do each time, given the event payload.',
    parameters: obj({ name: { type: 'string' }, prompt: { type: 'string' }, trigger_slug: { type: 'string' }, config_json: { type: 'string' } }, ['name', 'prompt', 'trigger_slug']),
    activity: 'working',
    label: 'Setting up a routine',
    impl: async (a, ctx) => {
      let config: Record<string, unknown> = {};
      try { config = a.config_json ? JSON.parse(a.config_json) : {}; } catch { return { output: 'config_json must be a JSON object string.' }; }
      try {
        const r = await createEventRoutine(ctx.userId, ctx.botId, { name: a.name, prompt: a.prompt, trigger_slug: a.trigger_slug, config });
        appendRow(ctx.botId, 'event', { type: 'event', event: 'routine-created', text: `Routine created: ${a.name} · ${describeEvent(`event:${String(a.trigger_slug).toUpperCase()}`)}`, ref: r.id });
        hub.emit(ctx.userId, { type: 'routines', botId: ctx.botId });
        return { output: JSON.stringify({ ok: true, routine_id: r.id }), summary: `Created event routine ${a.name}` };
      } catch (e: any) {
        return { output: `Could not create the trigger: ${e?.message ?? e}. If the app isn't connected, call request_app_connection first.` };
      }
    },
  },
  {
    name: 'stay_silent',
    description: 'End this turn without sending the user anything. Use during check-ins, routines or bot-to-bot exchanges when there is nothing worth telling the user.',
    parameters: obj({ reason: { type: 'string' } }),
    activity: 'working',
    label: 'Finishing up',
    impl: async () => ({ output: 'OK, staying silent. End your turn now without writing a reply.', endTurn: true, summary: 'Stayed silent' }),
  },
  {
    name: 'set_checkins',
    description: "Turn proactive check-ins on or off and set when they happen (only the primary Bot does check-ins). times are local 24h 'HH:MM' strings; timezone is IANA (e.g. America/Los_Angeles). Ask the user for their timezone if you don't know it.",
    parameters: obj({ enabled: { type: 'boolean' }, times: { type: 'array', items: { type: 'string' } }, timezone: { type: 'string' } }, ['enabled']),
    activity: 'working',
    label: 'Updating check-ins',
    impl: async (a, ctx) => {
      try {
        const r = setCheckins(ctx.userId, { enabled: !!a.enabled, times: a.times, timezone: a.timezone });
        return { output: JSON.stringify({ ok: true, ...r }), summary: r.enabled ? `Check-ins at ${r.times.join(', ')} ${r.timezone}` : 'Check-ins off' };
      } catch (e: any) {
        return { output: `Could not update check-ins: ${e?.message ?? e}` };
      }
    },
  },
  {
    name: 'list_routines',
    description: 'List your routines.',
    parameters: obj({}),
    activity: 'working',
    label: 'Checking routines',
    impl: async (_a, ctx) => ({ output: JSON.stringify(listRoutines(ctx.botId)) }),
  },
  {
    name: 'update_routine',
    description: 'Change or pause one of your routines.',
    parameters: obj({ routine_id: { type: 'string' }, name: { type: 'string' }, prompt: { type: 'string' }, schedule: { type: 'string' }, timezone: { type: 'string' }, enabled: { type: 'boolean' } }, ['routine_id']),
    activity: 'working',
    label: 'Updating a routine',
    impl: async (a, ctx) => {
      const cur = db.prepare('SELECT * FROM routines WHERE id=? AND bot_id=?').get(a.routine_id, ctx.botId) as any;
      if (!cur) return { output: 'No such routine.' };
      const next = { ...cur, name: a.name ?? cur.name, prompt: a.prompt ?? cur.prompt, schedule: a.schedule ?? cur.schedule, timezone: a.timezone ?? cur.timezone, enabled: a.enabled === undefined ? cur.enabled : a.enabled ? 1 : 0 };
      try { new Cron(next.schedule, { paused: true, timezone: next.timezone }); } catch (e: any) { return { output: `Invalid schedule: ${e.message}` }; }
      db.prepare('UPDATE routines SET name=?,prompt=?,schedule=?,timezone=?,enabled=? WHERE id=?').run(next.name, next.prompt, next.schedule, next.timezone, next.enabled, cur.id);
      const r = toRoutine(db.prepare('SELECT * FROM routines WHERE id=?').get(cur.id));
      r.enabled ? scheduleRoutine(r) : unscheduleRoutine(r.id);
      appendRow(ctx.botId, 'event', { type: 'event', event: 'routine-updated', text: `Routine updated: ${r.name} · ${r.enabled ? r.description : 'Paused'}`, ref: r.id });
      hub.emit(ctx.userId, { type: 'routines', botId: ctx.botId });
      return { output: JSON.stringify({ ok: true, routine: r }) };
    },
  },
  {
    name: 'delete_routine',
    description: 'Delete one of your routines.',
    parameters: obj({ routine_id: { type: 'string' } }, ['routine_id']),
    activity: 'working',
    label: 'Removing a routine',
    impl: async (a, ctx) => {
      unscheduleRoutine(a.routine_id);
      await deleteEventTrigger(a.routine_id);
      db.prepare('DELETE FROM routines WHERE id=? AND bot_id=?').run(a.routine_id, ctx.botId);
      hub.emit(ctx.userId, { type: 'routines', botId: ctx.botId });
      return { output: 'Deleted.' };
    },
  },
  {
    name: 'create_task',
    description: 'Track a piece of work the user asked for as a task (use one per request when asked for several things at once).',
    parameters: obj({ title: { type: 'string' } }, ['title']),
    activity: 'working',
    label: 'Making a task',
    impl: async (a, ctx) => {
      const id = newId('task');
      db.prepare("INSERT INTO tasks(id,bot_id,title,state,created_at,updated_at) VALUES (?,?,?,'working',?,?)").run(id, ctx.botId, a.title, now(), now());
      hub.emit(ctx.userId, { type: 'tasks', botId: ctx.botId });
      return { output: JSON.stringify({ task_id: id }) };
    },
  },
  {
    name: 'update_task',
    description: 'Update a task: state is working, needs_input, or done.',
    parameters: obj({ task_id: { type: 'string' }, state: { type: 'string', enum: ['working', 'needs_input', 'done'] }, note: { type: 'string' } }, ['task_id', 'state']),
    activity: 'working',
    label: 'Updating a task',
    impl: async (a, ctx) => {
      db.prepare('UPDATE tasks SET state=?, note=COALESCE(?, note), updated_at=? WHERE id=? AND bot_id=?').run(a.state, a.note ?? null, now(), a.task_id, ctx.botId);
      hub.emit(ctx.userId, { type: 'tasks', botId: ctx.botId });
      return { output: 'Updated.' };
    },
  },
  {
    name: 'send_to_bot',
    description: "Send a message to another Bot on the user's team (by name) to delegate work or ask a question. Their reply will arrive later as a new message to you.",
    parameters: obj({ bot_name: { type: 'string' }, message: { type: 'string' } }, ['bot_name', 'message']),
    activity: 'messaging_named',
    label: 'Messaging a Bot',
    impl: async (a, ctx) => {
      const target = botByName(ctx.userId, a.bot_name);
      if (!target) return { output: `No bot named "${a.bot_name}". Team: ${(db.prepare('SELECT name FROM bots WHERE user_id=?').all(ctx.userId) as any[]).map((b) => b.name).join(', ')}` };
      if (target.id === ctx.botId) return { output: 'That is you.' };
      if (target.kind === 'room') return { output: `"${target.name}" is a group chat; use post_to_group instead.` };
      if (ctx.depth >= 3) return { output: 'Too many hops between bots; answer the user directly instead.' };
      ctx.enqueueBotMessage(ctx.botId, target.id, String(a.message), ctx.depth + 1);
      return { output: `Sent to ${target.name}. Their reply will come back to you as a message.`, summary: `Messaged ${target.name}` };
    },
  },
  {
    name: 'spawn_subagent',
    description: 'Start a subagent: a helper copy of you with its own context and its own computer screen, to work on one goal in parallel (e.g. research one company each). It reports back to you as a message when done. Max 4 at a time.',
    parameters: obj({ goal: { type: 'string', description: 'Self-contained task with everything the subagent needs to know' }, label: { type: 'string', description: 'Short name, e.g. "Acme research"' } }, ['goal']),
    activity: 'messaging_named',
    label: 'Starting a helper',
    impl: async (a, ctx) => {
      if (ctx.depth >= 2) return { output: 'Subagents cannot start more subagents. Do the work yourself.' };
      try {
        const sub = createSubagent(ctx.botId, String(a.goal), a.label);
        ctx.enqueueBotMessage(ctx.botId, sub.id, String(a.goal), ctx.depth + 1);
        return { output: JSON.stringify({ ok: true, subagent_id: sub.id, name: sub.name, note: 'It will report back to you as a message. Continue with other work or end your turn.' }), summary: `Started ${sub.name}` };
      } catch (e: any) {
        return { output: String(e?.message ?? e) };
      }
    },
  },
  {
    name: 'list_subagents',
    description: 'List your subagents with their status and latest message.',
    parameters: obj({}),
    activity: 'working',
    label: 'Checking on helpers',
    impl: async (_a, ctx) => ({ output: JSON.stringify(listSubagents(ctx.botId)) }),
  },
  {
    name: 'message_subagent',
    description: 'Send a follow-up instruction to one of your subagents.',
    parameters: obj({ subagent_id: { type: 'string' }, message: { type: 'string' } }, ['subagent_id', 'message']),
    activity: 'messaging_named',
    label: 'Checking with a helper',
    impl: async (a, ctx) => {
      const sub = db.prepare('SELECT id FROM bots WHERE id=? AND parent_bot_id=?').get(a.subagent_id, ctx.botId) as any;
      if (!sub) return { output: 'No such subagent.' };
      ctx.enqueueBotMessage(ctx.botId, sub.id, String(a.message), ctx.depth + 1);
      return { output: 'Sent.' };
    },
  },
  {
    name: 'stop_subagent',
    description: 'Stop and remove one of your subagents (do this once you have its result).',
    parameters: obj({ subagent_id: { type: 'string' } }, ['subagent_id']),
    activity: 'working',
    label: 'Wrapping up a helper',
    impl: async (a, ctx) => {
      const { interrupt } = await import('./loop.js');
      interrupt(String(a.subagent_id));
      return { output: deleteSubagent(ctx.botId, String(a.subagent_id)) ? 'Stopped and removed.' : 'No such subagent.' };
    },
  },
  {
    name: 'create_group',
    description: "Create a group chat between the user and several Bots on the team (by name). It appears in the user's sidebar; when the user posts there, the relevant Bots answer.",
    parameters: obj({ name: { type: 'string' }, bot_names: { type: 'array', items: { type: 'string' } } }, ['name', 'bot_names']),
    activity: 'working',
    label: 'Setting up a group',
    impl: async (a, ctx) => {
      const ids: string[] = [];
      const missing: string[] = [];
      for (const n of (a.bot_names ?? []) as string[]) {
        const b = botByName(ctx.userId, n);
        if (b && b.kind !== 'room') ids.push(b.id); else missing.push(n);
      }
      if (ids.length < 2) return { output: `A group needs at least 2 Bots. Not found: ${missing.join(', ') || 'none'}.` };
      const id = createRoom(ctx.userId, String(a.name), [...new Set(ids)]);
      appendRow(id, 'event', { type: 'event', event: 'bot-message', text: `Group created with ${(a.bot_names as string[]).filter((n) => !missing.includes(n)).join(', ')}` });
      return { output: JSON.stringify({ ok: true, group_id: id, missing }), summary: `Created group ${a.name}` };
    },
  },
  {
    name: 'post_to_group',
    description: 'Post a message into a group chat you are a member of.',
    parameters: obj({ group_name: { type: 'string' }, text: { type: 'string' } }, ['group_name', 'text']),
    activity: 'messaging_named',
    label: 'Posting to the group',
    impl: async (a, ctx) => {
      const out = postToRoom(ctx.botId, String(a.group_name), String(a.text));
      return { output: out, summary: `Posted to ${a.group_name}`, endTurn: out === 'Posted to the group.' };
    },
  },
  {
    name: 'ask_user',
    description: 'Ask the user a multiple-choice question when you need a decision before continuing. Ends your turn; their answer arrives as their next message.',
    parameters: obj({ question: { type: 'string' }, options: { type: 'array', items: { type: 'string' } } }, ['question', 'options']),
    activity: 'waiting_for_you',
    label: 'Waiting on you',
    impl: async (a, ctx) => {
      appendRow(ctx.botId, 'card', { type: 'card', card: 'question', question: a.question, options: (a.options ?? []).slice(0, 6), status: 'pending' });
      return { output: 'Question shown to the user. Stop here and wait for their answer.', endTurn: true };
    },
  },
  {
    name: 'request_app_connection',
    description: 'Ask the user to connect an app (e.g. gmail, googlecalendar, slack, github, notion, linear) so you can use it. Use the Composio toolkit slug.',
    parameters: obj({ toolkit: { type: 'string' }, reason: { type: 'string' } }, ['toolkit', 'reason']),
    activity: 'connecting_service',
    label: 'Using a connected app',
    impl: async (a, ctx) => {
      const info = await toolkitInfo(String(a.toolkit).toLowerCase());
      if (!info) return { output: `Unknown toolkit "${a.toolkit}". Use COMPOSIO_SEARCH_TOOLS to find the right toolkit slug.` };
      appendRow(ctx.botId, 'card', { type: 'card', card: 'connect', toolkit: info.slug, toolkitName: info.name, logo: info.logo, reason: a.reason, status: 'pending' });
      return { output: `Asked the user to connect ${info.name}. Stop here; you'll be told when it's connected.`, endTurn: true };
    },
  },
];

// ---------- local computer (no Orgo): a browser + working folder on this PC ----------

async function localShot(ctx: ToolCtx, caption: string): Promise<ToolResult> {
  const s = await local.screenshot(ctx.botId);
  return {
    output: [
      { type: 'input_text', text: `${caption} Browser is ${s.width}x${s.height}px. Page: ${s.title || '(untitled)'} <${s.url}>` },
      { type: 'input_image', image_url: s.image },
    ],
    summary: caption,
  };
}

// ---------- coding tools (Ultracode): files in the Bot's own folder on this PC ----------

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.venv', 'venv', '__pycache__', '.cache', 'target', 'out']);
const rel = (botId: string, abs: string) => path.relative(local.insideFiles(botId), abs).replace(/\\/g, '/') || '.';

type Entry = { path: string; dir: boolean; skipped?: boolean };
function walk(root: string, maxDepth: number, limit: number): Entry[] {
  const out: Entry[] = [];
  const go = (dir: string, depth: number) => {
    if (out.length >= limit) return;
    let entries: fs.Dirent[] = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
    for (const e of entries) {
      if (out.length >= limit) return;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name)) { out.push({ path: p, dir: true, skipped: true }); continue; }
        out.push({ path: p, dir: true });
        if (depth < maxDepth) go(p, depth + 1);
      } else out.push({ path: p, dir: false });
    }
  };
  go(root, 1);
  return out;
}

const CODE_TOOLS: ToolDef[] = [
  {
    name: 'code_list',
    description: 'List files and folders in your working folder (or a subfolder), as a tree. node_modules, .git and build folders are skipped.',
    parameters: obj({ path: { type: 'string', description: 'Folder, relative to your working folder. Default "."' }, depth: { type: 'integer', description: 'How many levels deep (1-6, default 3)' } }),
    activity: 'working',
    label: 'Looking at files',
    impl: async (a, ctx) => {
      const root = local.insideFiles(ctx.botId, String(a.path ?? '.'));
      fs.mkdirSync(local.insideFiles(ctx.botId), { recursive: true });
      if (!fs.existsSync(root)) return { output: `No folder "${a.path}" yet.`, summary: 'Empty' };
      const items = walk(root, Math.min(Math.max(Number(a.depth ?? 3), 1), 6), 500).map((e) => rel(ctx.botId, e.path) + (e.dir ? '/' : '') + (e.skipped ? '  (not listed)' : ''));
      return { output: items.length ? items.join('\n') : '(empty)', summary: `${items.length} items` };
    },
  },
  {
    name: 'code_read',
    description: 'Read a text file from your working folder, with line numbers. Use offset/limit for long files.',
    parameters: obj({ path: { type: 'string' }, offset: { type: 'integer', description: 'First line (1-based)' }, limit: { type: 'integer', description: 'Max lines (default 400, max 2000)' } }, ['path']),
    activity: 'working',
    label: 'Reading code',
    impl: async (a, ctx) => {
      const file = local.insideFiles(ctx.botId, String(a.path));
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      const start = Math.max(Number(a.offset ?? 1), 1);
      const n = Math.min(Math.max(Number(a.limit ?? 400), 1), 2000);
      const body = lines.slice(start - 1, start - 1 + n).map((l, i) => `${String(start + i).padStart(5)}  ${l}`).join('\n').slice(0, 120_000);
      const more = start - 1 + n < lines.length ? `\n… ${lines.length - (start - 1 + n)} more lines (use offset ${start + n})` : '';
      return { output: `${a.path} (${lines.length} lines)\n${body}${more}`, summary: String(a.path) };
    },
  },
  {
    name: 'code_write',
    description: 'Create or overwrite a file in your working folder with the full content. Folders are created as needed. For small changes to an existing file, prefer code_edit.',
    parameters: obj({ path: { type: 'string' }, content: { type: 'string' } }, ['path', 'content']),
    activity: 'drafting_file',
    label: 'Writing code',
    impl: async (a, ctx) => {
      const file = local.insideFiles(ctx.botId, String(a.path));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const content = String(a.content ?? '');
      fs.writeFileSync(file, content, 'utf8');
      return { output: `Wrote ${a.path} (${content.split('\n').length} lines).`, summary: String(a.path) };
    },
  },
  {
    name: 'code_edit',
    description: 'Replace exact text in a file. old_text must appear exactly once (include enough surrounding lines), unless replace_all is true. Read the file first.',
    parameters: obj({ path: { type: 'string' }, old_text: { type: 'string' }, new_text: { type: 'string' }, replace_all: { type: 'boolean' } }, ['path', 'old_text', 'new_text']),
    activity: 'drafting_file',
    label: 'Editing code',
    impl: async (a, ctx) => {
      const file = local.insideFiles(ctx.botId, String(a.path));
      const src = fs.readFileSync(file, 'utf8');
      const oldText = String(a.old_text);
      if (!oldText) throw new Error('old_text is empty');
      const count = src.split(oldText).length - 1;
      if (count === 0) throw new Error('old_text was not found. Read the file again and copy the exact text.');
      if (count > 1 && !a.replace_all) throw new Error(`old_text appears ${count} times. Include more surrounding text, or set replace_all.`);
      const next = a.replace_all ? src.split(oldText).join(String(a.new_text)) : src.replace(oldText, () => String(a.new_text));
      fs.writeFileSync(file, next, 'utf8');
      return { output: `Edited ${a.path} (${a.replace_all ? count : 1} change${count > 1 && a.replace_all ? 's' : ''}).`, summary: String(a.path) };
    },
  },
  {
    name: 'code_search',
    description: 'Search file contents in your working folder with a regular expression. Returns file:line: text matches (max 200).',
    parameters: obj({ pattern: { type: 'string' }, path: { type: 'string', description: 'Folder to search, default "."' }, ignore_case: { type: 'boolean' } }, ['pattern']),
    activity: 'working',
    label: 'Searching code',
    impl: async (a, ctx) => {
      const root = local.insideFiles(ctx.botId, String(a.path ?? '.'));
      const re = new RegExp(String(a.pattern), a.ignore_case ? 'i' : '');
      const hits: string[] = [];
      for (const e of walk(root, 12, 5000)) {
        const p = e.path;
        if (hits.length >= 200 || e.dir) continue;
        let text = '';
        try { const st = fs.statSync(p); if (st.size > 1_000_000) continue; text = fs.readFileSync(p, 'utf8'); } catch { continue; }
        if (text.includes('\u0000')) continue;
        text.split(/\r?\n/).forEach((l, i) => { if (hits.length < 200 && re.test(l)) hits.push(`${rel(ctx.botId, p)}:${i + 1}: ${l.trim().slice(0, 240)}`); });
      }
      return { output: hits.length ? hits.join('\n') : 'No matches.', summary: `${hits.length} matches` };
    },
  },
  {
    name: 'ultracode_done',
    description: 'End Ultracode mode when the project is complete, tested and polished. Give a summary: what you built, where it is, how to run it, and what is left.',
    parameters: obj({ summary: { type: 'string' } }, ['summary']),
    activity: 'working',
    label: 'Finishing Ultracode',
    impl: async (a, ctx) => {
      stopUltra(ctx.botId, 'Ultracode finished: the Bot marked the project as done.');
      return { output: 'Ultracode is now off. Write your final summary to the user now (what you built, where, how to run it, what is left), then stop.', summary: 'Done' };
    },
  },
];

const LOCAL: Record<string, Partial<ToolDef>> = {
  computer_screenshot: {
    description: 'Take a screenshot of your own web browser (a private browser on the user’s PC that only you use). Use this before acting on the page.',
    impl: async (_a, ctx) => localShot(ctx, 'Current screen.'),
  },
  computer_click: { description: 'Click at pixel coordinates in your browser. Returns a fresh screenshot.', impl: async (a, ctx) => { await local.click(ctx.botId, a.x, a.y, a.button ?? 'left', !!a.double); return localShot(ctx, `Clicked (${a.x}, ${a.y}).`); } },
  computer_type: { description: 'Type text into the focused element in your browser. Returns a fresh screenshot.', impl: async (a, ctx) => { await local.typeText(ctx.botId, String(a.text)); return localShot(ctx, `Typed ${String(a.text).length} characters.`); } },
  computer_key: { impl: async (a, ctx) => { await local.pressKeys(ctx.botId, String(a.keys)); return localShot(ctx, `Pressed ${a.keys}.`); } },
  computer_scroll: { impl: async (a, ctx) => { await local.scroll(ctx.botId, a.x, a.y, a.direction, a.amount ?? 3); return localShot(ctx, `Scrolled ${a.direction}.`); } },
  computer_drag: { impl: async (a, ctx) => { await local.drag(ctx.botId, a); return localShot(ctx, 'Dragged.'); } },
  open_browser: {
    description: 'Open a URL in your browser (your own signed-in browser profile persists between uses). Returns a screenshot.',
    impl: async (a, ctx) => { await local.goto(ctx.botId, String(a.url)); return localShot(ctx, `Opened ${a.url}.`); },
  },
  save_file: {
    description: 'Save a deliverable (report, notes, CSV, code, markdown) to your Library so the user can open and download it.',
    impl: async (a, ctx) => {
      const name = String(a.filename).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'file.txt';
      local.saveFile(ctx.botId, name, String(a.content));
      return { output: JSON.stringify({ ok: true, file: name }), summary: `Saved ${name}` };
    },
  },
  shell: {
    description: process.platform === 'win32'
      ? 'Run a PowerShell command on the user’s Windows PC, inside your own working folder (your Library). The user approves each command. Use for files, scripts and quick data work. Output is truncated to 20k characters.'
      : 'Run a shell command on the user’s computer, inside your own working folder (your Library). The user approves each command. Output is truncated to 20k characters.',
    label: 'Running a command on your PC',
    impl: async (a, ctx) => {
      // Ultracode allows long builds and test runs (up to 20 minutes).
      const max = isUltra(ctx.botId) ? 1200 : 290;
      const r = await local.runShell(ctx.botId, String(a.command), Math.min(Math.max(a.timeout_seconds ?? 120, 1), max));
      return { output: JSON.stringify({ exit_code: r.exit_code, output: r.output.slice(-20000) }), summary: `exit ${r.exit_code}` };
    },
  },
};

const ACTIVE: ToolDef[] = [...TOOLS, ...(features.local && !features.cloud ? CODE_TOOLS : [])].map((t) => (features.local && LOCAL[t.name] ? { ...t, ...LOCAL[t.name] } : t))
  // In the cloud, a local shell would run on the shared server: never offer it.
  .filter((t) => !(features.cloud && features.local && t.name === 'shell'));

export const toolMap = new Map(ACTIVE.map((t) => [t.name, t]));

export function functionSchemas() {
  return ACTIVE.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.parameters }));
}

// ---------- approvals policy ----------

export type Decision = 'allow' | 'ask' | 'block';

export function policyFor(userId: string, toolName: string, args: any, botId?: string): { decision: Decision; key: string; toolkit?: string; title: string } {
  if (toolMap.has(toolName)) {
    // Commands run on the user's real PC, so they need approval unless the user chose "Always allow".
    if (features.local && toolName === 'shell') {
      const p = db.prepare('SELECT mode FROM policies WHERE user_id=? AND tool=?').get(userId, 'shell') as any;
      if (p?.mode === 'blocked') return { decision: 'block', key: 'shell', title: 'Shell: run a command on your PC' };
      // Ultracode: commands run without asking, except ones that look dangerous.
      if (botId && isUltra(botId)) {
        const why = dangerousCommand(String(args?.command ?? ''));
        return why ? { decision: 'ask', key: 'shell', title: `Shell: run a risky command (${why})` } : { decision: 'allow', key: 'shell', title: 'Shell: run a command on your PC' };
      }
      return { decision: p?.mode === 'always_allow' ? 'allow' : 'ask', key: 'shell', title: 'Shell: run a command on your PC' };
    }
    return { decision: 'allow', key: toolName, title: toolName };
  }
  const slugs = innerToolSlugs(toolName, args);
  if (!slugs.length) return { decision: 'allow', key: toolName, title: toolName };
  let decision: Decision = 'allow';
  let key = slugs[0];
  for (const slug of slugs) {
    const p = db.prepare('SELECT mode FROM policies WHERE user_id=? AND tool=?').get(userId, slug) as any;
    const mode = p?.mode ?? (isReadOnlySlug(slug) ? 'always_allow' : 'needs_approval');
    if (mode === 'blocked') return { decision: 'block', key: slug, title: humanizeSlug(slug) };
    if (mode === 'needs_approval') { decision = 'ask'; key = slug; }
  }
  return { decision, key, toolkit: key.split('_')[0].toLowerCase(), title: humanizeSlug(key) };
}

export function humanizeSlug(slug: string) {
  const parts = slug.split('_');
  const app = parts.shift() ?? '';
  return `${app.charAt(0) + app.slice(1).toLowerCase()}: ${parts.join(' ').toLowerCase()}`;
}

export async function runComposioTool(ctx: ToolCtx, name: string, args: any): Promise<ToolResult> {
  const r = await executeComposio(ctx.userId, name, args);
  const ok = r.resultType ? r.resultType === 'completed' : !r.error;
  const payload = ok ? r.data : { error: r.error, logId: r.logId };
  let out = JSON.stringify(payload ?? null);
  if (out.length > 60000) out = out.slice(0, 60000) + '…(truncated)';
  return { output: out, summary: ok ? 'done' : 'failed' };
}

export function activityFor(name: string): { kind: ActivityKind; label: string } {
  const t = toolMap.get(name);
  if (t) return { kind: t.activity, label: t.label };
  if (name === 'COMPOSIO_SEARCH_TOOLS' || name === 'COMPOSIO_GET_TOOL_SCHEMAS') return { kind: 'connecting_service', label: 'Using a connected app' };
  return { kind: 'connecting_service', label: 'Using a connected app' };
}

export function getBotName(botId: string) {
  return getBotRow(botId)?.name ?? 'Bot';
}
