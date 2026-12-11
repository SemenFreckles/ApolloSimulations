import NextAuth, { type NextAuthConfig } from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import Google from "next-auth/providers/google";
import Discord from "next-auth/providers/discord";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@apollo/db";
import { BRAND, RESERVED_USERNAMES, USERNAME_RE } from "@apollo/config";
import { mailConfigured, sendMail } from "@apollo/infra";

const providers: NextAuthConfig["providers"] = [];
const emailEnabled = mailConfigured();
// Sign-in links go through the same sender as every other email (Resend, or SMTP), with our own wording.
if (emailEnabled) providers.push({
  id: "nodemailer", type: "email", name: "Email", from: process.env.EMAIL_FROM ?? "", maxAge: 24 * 60 * 60, options: {},
  async sendVerificationRequest({ identifier, url }) {
    const res = await sendMail({
      to: identifier, subject: `Your sign-in link for ${BRAND.name}`,
      text: `Open this link to sign in to ${BRAND.name}:\n\n${url}\n\nIt works once and expires in 24 hours. If you did not ask for it, you can ignore this email.`,
    });
    if (!res.sent) throw new Error("The sign-in email could not be sent.");
  },
});
if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) providers.push(Google);
if (process.env.AUTH_DISCORD_ID && process.env.AUTH_DISCORD_SECRET) providers.push(Discord);

export const devLoginEnabled = process.env.ALLOW_DEV_LOGIN === "true" && process.env.NODE_ENV !== "production";
if (devLoginEnabled) {
  // Local development only: sign in as a seeded user, or create a throwaway account, by username.
  providers.push(
    Credentials({
      id: "dev",
      name: "Dev login",
      credentials: { username: {} },
      async authorize(creds) {
        const username = String(creds?.username ?? "").trim().toLowerCase();
        if (!USERNAME_RE.test(username)) return null;
        const existing = await prisma.profile.findUnique({ where: { username }, include: { user: true } });
        if (existing) return { id: existing.userId, email: existing.user.email, name: existing.displayName };
        const user = await prisma.user.create({
          data: { email: `${username}@dev.local`, name: username, emailVerified: new Date(), profile: { create: { username, displayName: username } } },
        });
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  );
}

export const enabledProviders = {
  email: emailEnabled,
  google: !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
  discord: !!(process.env.AUTH_DISCORD_ID && process.env.AUTH_DISCORD_SECRET),
  dev: devLoginEnabled,
};

async function uniqueUsername(seed: string): Promise<string> {
  let base = seed.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 18);
  if (base.length < 3 || RESERVED_USERNAMES.has(base)) base = `player_${base}`.slice(0, 18);
  for (let i = 0; ; i++) {
    const candidate = i === 0 ? base : `${base}${Math.floor(Math.random() * 9000 + 1000)}`;
    if (!(await prisma.profile.findUnique({ where: { username: candidate } }))) return candidate;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adapter: PrismaAdapter(prisma as any),
  session: { strategy: "jwt" },
  pages: { signIn: "/signin", verifyRequest: "/signin?sent=1", error: "/signin" },
  providers,
  callbacks: {
    async signIn({ user }) {
      if (!user.id) return true;
      const existing = await prisma.user.findUnique({ where: { id: user.id }, select: { status: true } });
      return existing?.status !== "BANNED";
    },
    jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      if (!user.id) return;
      const username = await uniqueUsername(user.name ?? user.email?.split("@")[0] ?? "player");
      await prisma.profile.create({ data: { userId: user.id, username, displayName: user.name ?? username } });
    },
  },
});
