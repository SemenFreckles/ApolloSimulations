/**
 * Notification emails, by category. Each can be switched off in Settings or from the
 * unsubscribe link in any email. "required" ones are about the account itself (a moderator's
 * decision on your prompt) and are always sent.
 */
export const EMAIL_CATEGORIES = [
  { id: "comments", label: "Comments and replies", hint: "Someone comments on your prompt or replies to your comment.", types: ["PROMPT_COMMENT", "PROMPT_REPLY"], required: false },
  { id: "remixes", label: "Remixes", hint: "Someone publishes a remix of your prompt.", types: ["PROMPT_REMIXED"], required: false },
  { id: "likes", label: "Like milestones", hint: "Your prompt reaches 10, 50, 100 likes and so on.", types: ["PROMPT_LIKE_MILESTONE"], required: false },
  { id: "follows", label: "Followers and people you follow", hint: "Someone follows you, or a creator you follow publishes.", types: ["NEW_FOLLOWER", "NEW_PROMPT"], required: false },
  { id: "moderation", label: "Decisions about your prompts", hint: "A prompt of yours passes review or is removed. Always sent.", types: ["PROMPT_APPROVED", "PROMPT_REMOVED"], required: true },
] as const;

export type EmailCategoryId = (typeof EMAIL_CATEGORIES)[number]["id"];
export const isEmailCategory = (v: string): v is EmailCategoryId => EMAIL_CATEGORIES.some((c) => c.id === v);
export const emailCategoryOf = (type: string) => EMAIL_CATEGORIES.find((c) => (c.types as readonly string[]).includes(type));

/** Whether an account with these stored preferences wants a category. Everything is on until switched off. */
export function emailWanted(prefs: unknown, category: EmailCategoryId): boolean {
  const c = EMAIL_CATEGORIES.find((x) => x.id === category)!;
  if (c.required) return true;
  const p = (prefs && typeof prefs === "object" ? prefs : {}) as Record<string, unknown>;
  return p.all !== false && p[category] !== false;
}
