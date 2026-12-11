/**
 * Admin accounts, from the server's command line:
 *
 *   npm run admin -- list
 *   npm run admin -- grant someone@example.com      make an existing account an admin
 *   npm run admin -- revoke someone@example.com     back to an ordinary account
 *   npm run admin -- reset-2fa someone@example.com  clear two-step sign-in so it can be set up again
 */
import { logAction, prisma } from "@apollo/db";

async function main() {
  const [cmd, email] = process.argv.slice(2);
  if (cmd === "list") {
    const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { email: true, totpEnabledAt: true, status: true } });
    for (const a of admins) console.log(`${a.email}  ${a.status.toLowerCase()}  two-step: ${a.totpEnabledAt ? "on" : "NOT SET UP"}`);
    if (!admins.length) console.log("There are no admin accounts.");
    return;
  }
  if (!email || !["grant", "revoke", "reset-2fa"].includes(cmd ?? "")) { console.log("Usage: npm run admin -- list | grant <email> | revoke <email> | reset-2fa <email>"); process.exitCode = 1; return; }
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user) { console.log(`No account has the address ${email}. The person must sign in once first.`); process.exitCode = 1; return; }
  if (cmd === "grant") await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN" } });
  if (cmd === "revoke") await prisma.user.update({ where: { id: user.id }, data: { role: "USER", totpSecret: null, totpEnabledAt: null, totpRecovery: [] } });
  if (cmd === "reset-2fa") await prisma.user.update({ where: { id: user.id }, data: { totpSecret: null, totpEnabledAt: null, totpRecovery: [] } });
  await logAction(prisma, { action: `admin_${cmd!.replace("-", "_")}`, targetType: "PROFILE", targetId: user.id, reason: "From the command line" });
  console.log(cmd === "grant" ? `${email} is now an admin. They will be asked to set up two-step sign-in on their first visit to /admin.` : cmd === "revoke" ? `${email} is no longer an admin.` : `Two-step sign-in was cleared for ${email}. They will set it up again on their next visit to /admin.`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => process.exit());
