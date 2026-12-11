import type { PrismaClient } from "@prisma/client";
import { raiseFlag } from "./moderation";

/**
 * Claude API cost controls.
 *
 * Every call the site makes goes through `claudeAllowed` first and `recordClaudeUse` after.
 * Spend is estimated from the tokens each response reports and kept per day and feature, so
 * the cap survives restarts and is shared by every server. When the day's cap is reached,
 * callers fall back: "Help me expand" says it is unavailable today, and new prompts are held
 * for a person to review instead of being checked automatically.
 */

/** US dollars per million tokens (input, output). Unknown models are priced as the dearest, so the estimate errs high. */
export const CLAUDE_PRICES: Record<string, readonly [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-opus-5": [5, 25],
  "claude-opus-4-8": [5, 25],
  "claude-sonnet-5-5": [2, 10],
  "claude-sonnet-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-fable-5-2": [8, 40],
};
const DEAREST = [10, 50] as const;

export interface ClaudeTokens {
  input_tokens?: number | null; output_tokens?: number | null;
  cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null;
}

/** Estimated cost of one response, in millionths of a dollar. Cache writes cost 1.25× input and cache reads 0.1×. */
export function claudeCostMicros(model: string, u: ClaudeTokens): number {
  const [inp, out] = CLAUDE_PRICES[model] ?? Object.entries(CLAUDE_PRICES).find(([id]) => model.startsWith(id))?.[1] ?? DEAREST;
  const input = (u.input_tokens ?? 0) + 1.25 * (u.cache_creation_input_tokens ?? 0) + 0.1 * (u.cache_read_input_tokens ?? 0);
  return Math.ceil(input * inp + (u.output_tokens ?? 0) * out);
}

/** The hard daily cap in dollars. CLAUDE_DAILY_BUDGET_USD; 0 switches Claude features off entirely. */
export function claudeDailyBudgetUsd(): number {
  const raw = process.env.CLAUDE_DAILY_BUDGET_USD?.trim();
  const n = Number(raw);
  return raw && Number.isFinite(n) && n >= 0 ? n : 20;
}

export const CLAUDE_ALERT_LEVELS = [50, 80, 100] as const;
const dayOf = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

export async function claudeSpentMicros(db: PrismaClient, now = new Date()): Promise<number> {
  const sum = await db.claudeUsage.aggregate({ where: { day: dayOf(now) }, _sum: { costMicros: true } });
  return Number(sum._sum.costMicros ?? 0n);
}

/** Whether another call may be made today. A refusal is counted, so the admin page shows how often people hit the cap. */
export async function claudeAllowed(db: PrismaClient, feature: string, now = new Date()): Promise<boolean> {
  const cap = claudeDailyBudgetUsd() * 1_000_000;
  if (cap > 0 && (await claudeSpentMicros(db, now)) < cap) return true;
  const day = dayOf(now);
  await db.claudeUsage.upsert({ where: { day_feature: { day, feature } }, create: { day, feature, refused: 1 }, update: { refused: { increment: 1 } } });
  return false;
}

export interface ClaudeUseResult { costMicros: number; crossed: number[]; spentUsd: number; budgetUsd: number }

/**
 * Records one finished call and returns the alert levels (50, 80, 100) this call crossed, each
 * reported once a day. The caller emails the admins; a flag is also left in the admin queue.
 */
export async function recordClaudeUse(db: PrismaClient, feature: string, model: string, usage: ClaudeTokens, now = new Date()): Promise<ClaudeUseResult> {
  const day = dayOf(now), costMicros = claudeCostMicros(model, usage);
  const input = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0), output = usage.output_tokens ?? 0;
  await db.claudeUsage.upsert({
    where: { day_feature: { day, feature } },
    create: { day, feature, calls: 1, inputTokens: input, outputTokens: output, costMicros },
    update: { calls: { increment: 1 }, inputTokens: { increment: input }, outputTokens: { increment: output }, costMicros: { increment: costMicros } },
  });
  const budgetUsd = claudeDailyBudgetUsd(), cap = budgetUsd * 1_000_000, after = await claudeSpentMicros(db, now), before = after - costMicros;
  const crossed: number[] = [];
  if (cap > 0) {
    const label = day.toISOString().slice(0, 10);
    for (const level of CLAUDE_ALERT_LEVELS) {
      const line = (cap * level) / 100;
      if (before >= line || after < line) continue;
      const summary = level === 100
        ? `Claude spend reached today's cap of $${budgetUsd.toFixed(2)}. "Help me expand" is off and new prompts are held for review until midnight UTC.`
        : `Claude spend passed ${level}% of today's cap of $${budgetUsd.toFixed(2)}.`;
      if (await raiseFlag(db, { kind: `claude_spend_${level}`, targetType: "SYSTEM", targetId: label, summary, data: { level, spentUsd: after / 1_000_000, budgetUsd } })) crossed.push(level);
    }
  }
  return { costMicros, crossed, spentUsd: after / 1_000_000, budgetUsd };
}

export interface ClaudeDay { day: string; calls: number; refused: number; costUsd: number; byFeature: Record<string, { calls: number; refused: number; costUsd: number }> }

/** The last `days` days of use, newest first, for the admin page. */
export async function claudeHistory(db: PrismaClient, days = 14, now = new Date()): Promise<ClaudeDay[]> {
  const rows = await db.claudeUsage.findMany({ where: { day: { gte: new Date(dayOf(now).getTime() - (days - 1) * 86400_000) } }, orderBy: { day: "desc" } });
  const out = new Map<string, ClaudeDay>();
  for (let i = 0; i < days; i++) {
    const d = new Date(dayOf(now).getTime() - i * 86400_000).toISOString().slice(0, 10);
    out.set(d, { day: d, calls: 0, refused: 0, costUsd: 0, byFeature: {} });
  }
  for (const r of rows) {
    const d = out.get(r.day.toISOString().slice(0, 10));
    if (!d) continue;
    const costUsd = Number(r.costMicros) / 1_000_000;
    d.calls += r.calls; d.refused += r.refused; d.costUsd += costUsd;
    d.byFeature[r.feature] = { calls: r.calls, refused: r.refused, costUsd };
  }
  return [...out.values()];
}
