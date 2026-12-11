import { BRAND, LEGAL_DOCS, MIN_AGE, flagDefault } from "@apollo/config";
import Link from "next/link";
import { redirect } from "next/navigation";
import { enabledProviders, signIn } from "@/auth";
import { getViewer } from "@/lib/session";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string; age?: string }> }) {
  if (await getViewer()) redirect("/");
  const { sent, error, age } = await searchParams;
  return (
    <div className="mx-auto max-w-sm py-12">
      <h1 className="text-center text-3xl font-semibold tracking-tight">Sign in to {BRAND.name}</h1>
      <p className="mt-2 text-center text-sm text-dim">Write and publish {BRAND.items}, follow creators, keep your likes.</p>
      {!flagDefault("PUBLIC_SIGNUP") && <p className="card mt-8 p-4 text-sm text-dim"><strong className="text-ink">Private beta.</strong> New accounts need an invite code; you will be asked for it after signing in. No invite? <Link href="/#waitlist" className="text-sun hover:underline">Join the waitlist</Link>.</p>}
      {age && <p role="alert" className="card mt-8 border-danger/40 p-4 text-sm">You need to be {MIN_AGE} or older to use {BRAND.name}, so we have not kept an account for you.</p>}

      {sent && <p className="card mt-8 p-4 text-sm">Check your inbox - we sent you a sign-in link.</p>}
      {error && <p className="card mt-8 border-danger/40 p-4 text-sm text-danger">We couldn&apos;t sign you in. Please try again.</p>}

      <div className="mt-8 space-y-3">
        {enabledProviders.google && (
          <form action={async () => { "use server"; await signIn("google", { redirectTo: "/welcome" }); }}>
            <button className="btn w-full">Continue with Google</button>
          </form>
        )}
        {enabledProviders.discord && (
          <form action={async () => { "use server"; await signIn("discord", { redirectTo: "/welcome" }); }}>
            <button className="btn w-full">Continue with Discord</button>
          </form>
        )}
        {enabledProviders.email && (
          <form
            className="space-y-3 pt-2"
            action={async (form: FormData) => { "use server"; await signIn("nodemailer", { email: String(form.get("email")), redirectTo: "/welcome" }); }}
          >
            <input name="email" type="email" required placeholder="you@example.com" aria-label="Email address" className="input" />
            <SubmitButton className="btn btn-primary w-full" pendingText="Sending link...">Email me a sign-in link</SubmitButton>
          </form>
        )}
      </div>

      <p className="mt-6 text-center text-xs text-dim">New here? You will be asked to agree to the <a href={LEGAL_DOCS.terms.path} className="text-sun hover:underline">{LEGAL_DOCS.terms.title}</a> and <a href={LEGAL_DOCS.privacy.path} className="text-sun hover:underline">{LEGAL_DOCS.privacy.title}</a> before your account is used.</p>

      {enabledProviders.dev && (
        <div className="card mt-10 p-5">
          <p className="badge text-sun">Development only</p>
          <p className="mt-3 text-sm text-dim">Sign in as a seeded user (<code>nova</code>, <code>mission_control</code>, or a demo creator such as <code>marisol</code>) or type a new username to create an account.</p>
          <form
            className="mt-4 flex gap-2"
            action={async (form: FormData) => { "use server"; await signIn("dev", { username: String(form.get("username")), redirectTo: "/welcome" }); }}
          >
            <input name="username" required pattern="[a-z0-9_]{3,24}" placeholder="username" aria-label="Username" className="input" />
            <SubmitButton className="btn btn-primary shrink-0">Dev sign in</SubmitButton>
          </form>
        </div>
      )}
    </div>
  );
}
