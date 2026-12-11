import nodemailer from "nodemailer";

/**
 * Sends a plain-text email through EMAIL_SERVER (the same SMTP setting sign-in links use).
 * With no server configured nothing is sent: the message is written to the server log and
 * the caller is told, so the admin can pass the content on by hand.
 */
export async function sendMail(msg: { to: string; subject: string; text: string }): Promise<{ sent: boolean; error?: string }> {
  const server = process.env.EMAIL_SERVER;
  if (!server) {
    console.log(`[mail] EMAIL_SERVER is not set. Not sent:\n  To: ${msg.to}\n  Subject: ${msg.subject}\n  ${msg.text.replace(/\n/g, "\n  ")}`);
    return { sent: false };
  }
  try {
    await nodemailer.createTransport(server).sendMail({ from: process.env.EMAIL_FROM, ...msg });
    return { sent: true };
  } catch (e) {
    console.error("[mail] send failed:", e instanceof Error ? e.message : e);
    return { sent: false, error: "The mail server refused the message." };
  }
}
