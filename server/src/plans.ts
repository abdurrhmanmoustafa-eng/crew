import { db } from './db.js';
import { env } from './env.js';
import { usageFor } from './agent/claude.js';

// Plans and monthly AI budgets. In the cloud, Crew pays for AI with its own keys, so each account
// gets a monthly budget (in USD of model cost) and Bots pause when it runs out until next month.
// Override the amounts with CREW_PLAN_LIMITS="pro:10,extra:35,ultra:100".

export type PlanId = string;

function parseLimits(): Record<PlanId, number> {
  const raw = (process.env.CREW_PLAN_LIMITS ?? '').trim();
  // Pro $30/mo, Extra $100/mo, Ultra $300/mo: about a third of the price goes to AI.
  const out: Record<PlanId, number> = { pro: 10, extra: 35, ultra: 100 };
  if (!raw) return out;
  for (const part of raw.split(',')) {
    const [k, v] = part.split(':').map((s) => s.trim());
    if (k && Number.isFinite(Number(v))) out[k] = Number(v);
  }
  return out;
}

export const PLAN_LIMITS = parseLimits();
export const DEFAULT_PLAN: PlanId = process.env.CREW_DEFAULT_PLAN?.trim() || 'pro';
/** Limits apply in the cloud (Crew's keys). On your own PC with your own keys, there's no cap. */
export const limitsOn = () => env.cloud || process.env.CREW_LIMITS === '1';

const monthStart = (d = new Date()) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
const nextMonth = (d = new Date()) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);

export function planOf(userId: string): PlanId {
  const r = db.prepare('SELECT plan FROM users WHERE id=?').get(userId) as any;
  const p = r?.plan || DEFAULT_PLAN;
  return p in PLAN_LIMITS ? p : DEFAULT_PLAN;
}

export function setPlan(userId: string, plan: PlanId) {
  if (!(plan in PLAN_LIMITS)) throw new Error(`Unknown plan "${plan}"`);
  db.prepare('UPDATE users SET plan=? WHERE id=?').run(plan, userId);
}

export function usageStatus(userId: string) {
  const plan = planOf(userId);
  const limitUsd = PLAN_LIMITS[plan];
  const usedUsd = usageFor(userId, monthStart()).costUsd;
  return {
    enforced: limitsOn(),
    plan,
    plans: PLAN_LIMITS,
    limitUsd,
    usedUsd: Math.round(usedUsd * 10000) / 10000,
    percent: limitUsd > 0 ? Math.min(100, Math.round((usedUsd / limitUsd) * 100)) : 100,
    over: limitsOn() && usedUsd >= limitUsd,
    resetsAt: nextMonth(),
  };
}

/** Null if the user may use AI now; otherwise a friendly reason. */
export function aiBlockedReason(userId: string): string | null {
  if (!limitsOn()) return null;
  const s = usageStatus(userId);
  if (!s.over) return null;
  const date = new Date(s.resetsAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
  return `You've used this month's AI allowance on the ${s.plan[0].toUpperCase()}${s.plan.slice(1)} plan. Your Bots will be back on ${date}, or upgrade your plan to keep going now.`;
}
