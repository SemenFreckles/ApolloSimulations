/**
 * Sends notification emails: one grouped email per person for things they have not yet seen
 * on the site. The worker runs this every hour; `npm run emails:send` runs it once by hand.
 */
import { collectDigests, prisma } from "@apollo/db";
import { mailConfigured, sendMail } from "@apollo/infra";

export async function sendDigestsOnce(now = new Date()): Promise<{ sent: number; failed: number }> {
  // Without a mail service the notifications are left alone, to go out once one is set up.
  if (!mailConfigured()) return { sent: 0, failed: 0 };
  let sent = 0, failed = 0;
  for (const d of await collectDigests(prisma, now)) {
    const res = await sendMail({ to: d.to, subject: d.subject, text: d.text, unsubscribeUrl: d.unsubscribeUrl });
    if (res.sent) sent++; else failed++;
  }
  return { sent, failed };
}

if (process.argv[1]?.endsWith("send-digests.ts")) {
  sendDigestsOnce()
    .then((r) => { console.log(mailConfigured() ? `Sent ${r.sent} notification ${r.sent === 1 ? "email" : "emails"}${r.failed ? `, ${r.failed} failed` : ""}.` : "No mail service is configured (RESEND_API_KEY or EMAIL_SERVER). Nothing sent."); })
    .catch((e) => { console.error(e); process.exitCode = 1; })
    .finally(() => process.exit());
}
