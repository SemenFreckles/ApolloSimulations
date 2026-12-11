import { BRAND } from "@apollo/config";
import { claudeAllowed, prisma, recordClaudeUse, type ClaudeTokens } from "@apollo/db";
import { sendMail } from "./mail";

/**
 * The web app's side of the Claude cost controls (see packages/db/src/claude.ts).
 * `claudeGate` before a call, `claudeDone` after it. Neither ever throws: a problem with the
 * accounting must not break publishing or drafting.
 */
export async function claudeGate(feature: "expand" | "moderation"): Promise<boolean> {
  try { return await claudeAllowed(prisma, feature); } catch (e) { console.error("[claude] budget check failed:", e); return true; }
}

export async function claudeDone(feature: "expand" | "moderation", res: { model: string; usage: ClaudeTokens }): Promise<void> {
  try {
    const r = await recordClaudeUse(prisma, feature, res.model, res.usage);
    for (const level of r.crossed) await alertAdmins(level, r.spentUsd, r.budgetUsd);
  } catch (e) { console.error("[claude] could not record usage:", e); }
}

async function alertAdmins(level: number, spentUsd: number, budgetUsd: number) {
  const admins = await prisma.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" }, select: { email: true } });
  const what = level >= 100
    ? `Claude API spend has reached today's cap ($${spentUsd.toFixed(2)} of $${budgetUsd.toFixed(2)}).\n\nUntil midnight UTC, "Help me expand" is switched off and newly published prompts are held for a person to review at ${process.env.APP_URL ?? ""}/admin/prompts.`
    : `Claude API spend has passed ${level}% of today's cap ($${spentUsd.toFixed(2)} of $${budgetUsd.toFixed(2)}).`;
  const text = `${what}\n\nThe cap is CLAUDE_DAILY_BUDGET_USD. Details: ${process.env.APP_URL ?? ""}/admin`;
  console.warn(`[claude] spend alert ${level}%: $${spentUsd.toFixed(2)} of $${budgetUsd.toFixed(2)}`);
  for (const a of admins) await sendMail({ to: a.email, subject: `${BRAND.name}: Claude spend at ${level}% of today's cap`, text });
}
