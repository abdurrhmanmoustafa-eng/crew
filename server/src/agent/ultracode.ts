import { db, now } from '../db.js';
import { appendRow, emitBot } from '../store.js';

/**
 * Ultracode: a Bot codes on its own for hours. It gets file tools for its working folder, the strongest
 * model, a careful engineering workflow, and keeps going (in chunks, so your messages still get through)
 * until it says the project is done, you press Stop, or the time limit is reached. While it's on,
 * commands run without asking, except ones that look dangerous.
 */

export const MAX_HOURS = 12;

export function ultraUntil(botId: string): number {
  return Number((db.prepare('SELECT ultracode_until AS u FROM bots WHERE id=?').get(botId) as any)?.u ?? 0);
}
export const isUltra = (botId: string) => ultraUntil(botId) > now();

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function startUltra(botId: string, hours: number) {
  const h = Math.min(Math.max(hours, 0.25), MAX_HOURS);
  const until = now() + Math.round(h * 3600_000);
  db.prepare('UPDATE bots SET ultracode_until=?, updated_at=? WHERE id=?').run(until, now(), botId);
  appendRow(botId, 'event', { type: 'event', event: 'ultracode', text: `Ultracode on until ${clock(until)}. Send the project to build.` } as any);
  emitBot(botId);
  return until;
}

export function stopUltra(botId: string, text: string) {
  if (!ultraUntil(botId)) return;
  db.prepare('UPDATE bots SET ultracode_until=0, updated_at=? WHERE id=?').run(now(), botId);
  appendRow(botId, 'event', { type: 'event', event: 'ultracode', text } as any);
  emitBot(botId);
}

/** Commands that still need the user's OK in Ultracode (system-level or wide deletes). Returns why, or null. */
export function dangerousCommand(cmd: string): string | null {
  const c = cmd.replace(/\s+/g, ' ');
  const rules: [RegExp, string][] = [
    [/\b(format(\.com)?\s+[a-z]:|diskpart|bcdedit|vssadmin|cipher\s+\/w|fsutil)\b/i, 'changes disks or the system'],
    [/\b(shutdown|restart-computer|stop-computer|logoff)\b/i, 'shuts down or restarts the PC'],
    [/\b(reg(\.exe)?\s+(delete|add)|remove-itemproperty|set-itemproperty\s+.*hk(lm|cu))\b/i, 'changes the Windows registry'],
    [/\b(set-executionpolicy|set-mppreference|netsh\s+advfirewall|disable-?(windowsoptionalfeature|netadapter))\b/i, 'changes security settings'],
    [/\b(net\s+user|net\s+localgroup|new-localuser|add-localgroupmember)\b/i, 'changes user accounts'],
    [/\b(remove-item|rm|del|rd|rmdir)\b[^|;&]*\s(-recurse|-r|-rf|-fr|\/s)\b[^|;&]*(\s|["'])([a-z]:\\?|~|\$home|\$env:userprofile|\/)(\s|["']|$)/i, 'deletes a whole drive or home folder'],
    [/\b(remove-item|rm|del|rd|rmdir)\b[^|;&]*\b(windows|system32|program files|appdata)\b/i, 'deletes system or app folders'],
    [/\bgit\s+push\b[^|;&]*(--force|-f)\b/i, 'force-pushes with git'],
    [/\b(npm|pnpm|yarn)\s+publish\b/i, 'publishes a package'],
    [/\b(invoke-webrequest|iwr|curl|wget)\b[^|;&]*\|\s*(iex|invoke-expression|bash|sh|powershell)\b/i, 'downloads and runs a script'],
  ];
  for (const [re, why] of rules) if (re.test(c)) return why;
  return null;
}

/** Extra system-prompt section while Ultracode is on. */
export function ultraPrompt(botId: string, isWindows: boolean): string {
  const until = ultraUntil(botId);
  if (until <= now()) return '';
  const mins = Math.round((until - now()) / 60000);
  return `
## ULTRACODE MODE (on, about ${mins >= 90 ? `${Math.round(mins / 60)} hours` : `${mins} minutes`} left, until ${clock(until)})
You are working as a world-class senior software engineer, autonomously, for a long session. Do the best engineering work you can. The user is not watching each step: don't stop to ask unless you are truly blocked by a decision only they can make.

Your workspace is your own folder on the user's PC; all paths are relative to it. Use code_list, code_read, code_search, code_write and code_edit for files, and shell (${isWindows ? 'PowerShell on Windows' : 'bash'}) to install packages, build, run and test. Commands run without asking now, except risky ones.

How to work:
1. Understand the goal. If the request is vague, make sensible decisions and write them down instead of asking.
2. Write PLAN.md first: the goal, the architecture, the files, and a checklist of milestones. Keep it updated as you go (tick items off).
3. Build in small, complete steps. After each step, run it: build, run tests, lint, start the program and check the output. Never assume code works; prove it.
4. Read errors carefully and fix the root cause. If something fails twice the same way, step back and try a different approach.
5. Write tests for the important logic and run them. Add a README.md with what it is and exactly how to run it.
6. Keep quality high: clear structure, good names, no dead code, handle errors and edge cases, sensible defaults. Prefer well-known, stable libraries.
7. Before you say you're done, review your own work like a strict code reviewer: re-read the main files, run everything from a clean state, and fix what you find. Then polish.
8. Post a short progress update in chat (2-4 lines) about every 20 steps: what's done, what's next.
9. When the project is complete, tested and polished, call ultracode_done with a summary: what you built, where it is, how to run it, and anything left to do. Don't call it early: if there's time left, keep improving (features from the plan, tests, edge cases, docs, performance, UX).
10. Never touch files outside your folder unless the user asked. Never run destructive system commands.`;
}

export const ULTRA_NUDGE =
  "Keep going. You're in Ultracode mode and time remains. Check PLAN.md, run and test what's there, fix problems, then continue with the next milestone or improve quality. Only call ultracode_done when the project is complete, tested and polished.";
