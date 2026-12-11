import { BRAND, EMAIL_CATEGORIES } from "@apollo/config";
import { prisma, unsubscribe, unsubscribeTokenOk } from "@apollo/db";
import { rateLimit } from "@apollo/infra";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/components/SubmitButton";
import { clientIp } from "@/lib/guard";

export const metadata = { title: "Email preferences", robots: { index: false } };

/**
 * Where the unsubscribe link in an email leads. No sign-in needed: the link itself is signed.
 * The change is made by pressing the button, not by opening the page, because mail scanners
 * open links on their own.
 */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ u?: string; c?: string; t?: string; done?: string }> }) {
  const { u = "", c = "", t = "", done } = await searchParams;
  const valid = unsubscribeTokenOk(u, c, t);
  const what = c === "all" ? "all optional emails" : `"${EMAIL_CATEGORIES.find((x) => x.id === c)?.label ?? ""}" emails`;
  async function confirm() {
    "use server";
    if (!unsubscribeTokenOk(u, c, t) || !(await rateLimit(`unsub:${await clientIp()}`, 30, 3600))) return;
    await unsubscribe(prisma, u, c as "all");
    redirect(`/unsubscribe?u=${encodeURIComponent(u)}&c=${c}&t=${t}&done=1`);
  }
  return (
    <div className="mx-auto max-w-md py-12 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Email preferences</h1>
      {!valid ? (
        <p role="alert" className="card mt-8 p-6 text-sm text-dim">This unsubscribe link is not valid. Sign in and open Settings to choose which emails you get.</p>
      ) : done ? (
        <p role="status" className="card mt-8 border-ok/40 p-6 text-sm">Done. {BRAND.name} will no longer send this account {what}. You can change this any time in <a href="/settings#emails" className="text-sun hover:underline">Settings</a>.</p>
      ) : (
        <form action={confirm} className="card mt-8 space-y-5 p-6 text-sm">
          <p>Stop {BRAND.name} sending {what} to this account?</p>
          <SubmitButton className="btn btn-primary w-full" pendingText="Saving...">Unsubscribe</SubmitButton>
          <p className="text-xs text-dim">Emails about decisions on your own prompts are always sent.</p>
        </form>
      )}
    </div>
  );
}
