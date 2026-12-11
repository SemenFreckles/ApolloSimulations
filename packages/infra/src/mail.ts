import nodemailer from "nodemailer";

/**
 * Transactional email: sign-in links, invites, account notices and notification digests.
 *
 * Sent through Resend when RESEND_API_KEY is set, otherwise through EMAIL_SERVER (any SMTP
 * server). With neither, nothing is sent: the message is written to the server log and the
 * caller is told, so nothing fails silently and local development needs no mail account.
 *
 * EMAIL_FROM must be an address on a domain verified with the provider (SPF, DKIM and DMARC
 * are set up in DNS; see docs/ops.md).
 */
export interface Mail {
  to: string; subject: string; text: string;
  /** A link that unsubscribes with one click. Adds the List-Unsubscribe headers mail providers look for. */
  unsubscribeUrl?: string;
}

export const mailConfigured = () => !!(process.env.RESEND_API_KEY || process.env.EMAIL_SERVER);
const resendUrl = () => `${(process.env.RESEND_API_URL ?? "https://api.resend.com").replace(/\/$/, "")}/emails`;

export async function sendMail(msg: Mail): Promise<{ sent: boolean; error?: string }> {
  const from = process.env.EMAIL_FROM;
  const headers: Record<string, string> = msg.unsubscribeUrl ? { "List-Unsubscribe": `<${msg.unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : {};
  try {
    if (process.env.RESEND_API_KEY) {
      const res = await fetch(resendUrl(), {
        method: "POST", signal: AbortSignal.timeout(10_000),
        headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, text: msg.text, headers }),
      });
      if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return { sent: true };
    }
    if (process.env.EMAIL_SERVER) {
      await nodemailer.createTransport(process.env.EMAIL_SERVER).sendMail({ from, to: msg.to, subject: msg.subject, text: msg.text, headers });
      return { sent: true };
    }
  } catch (e) {
    console.error("[mail] send failed:", e instanceof Error ? e.message : e);
    return { sent: false, error: "The mail service refused the message." };
  }
  console.log(`[mail] No mail service is configured. Not sent:\n  To: ${msg.to}\n  Subject: ${msg.subject}\n  ${msg.text.replace(/\n/g, "\n  ")}`);
  return { sent: false };
}
