import Link from "next/link";
import { FLAGS, FLAG_KEYS, flagDefault, type FlagKey } from "@apollo/config";
import { prisma } from "@apollo/db";
import { adminClearFlag } from "@/app/s/actions";
import { FlagForm } from "@/components/FlagForm";
import { SubmitButton } from "@/components/SubmitButton";
import { timeAgo } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Feature flags" };

export default async function FlagsPage() {
  await requireAdmin();
  const overrides = await prisma.userFlag.findMany({ orderBy: { createdAt: "desc" }, include: { user: { select: { profile: { select: { username: true } } } } } });
  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <div>
        <p className="text-sm text-dim"><Link href="/admin" className="hover:text-ink">Moderation</Link> / Feature flags</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Feature flags</h1>
        <p className="mt-2 text-sm text-dim">Each flag is an environment variable, on only when it is set to <code>true</code>. Changing one means changing the environment and restarting. While a feature is off its pages return 404 and its links, actions and APIs are unavailable. Below, you can switch a feature on or off for single accounts without touching the environment.</p>
      </div>

      <section>
        <h2 className="section-title mb-4">Current state</h2>
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-dim"><tr><th className="p-4 font-medium">Feature</th><th className="p-4 font-medium">Variable</th><th className="p-4 font-medium">For everyone</th><th className="p-4 font-medium">Per-account</th></tr></thead>
            <tbody className="divide-y divide-line">
              {FLAG_KEYS.map((k) => {
                const on = flagDefault(k), mine = overrides.filter((o) => o.flag === k);
                return (
                  <tr key={k} data-flag={k}>
                    <td className="p-4"><span className="font-medium">{FLAGS[k].label}</span><span className="mt-0.5 block text-xs text-dim">{FLAGS[k].description}</span></td>
                    <td className="p-4"><code className="text-xs">{FLAGS[k].env}</code></td>
                    <td className="p-4"><span className={`badge ${on ? "text-ok" : ""}`}>{on ? "On" : "Off"}</span></td>
                    <td className="p-4 text-dim">{!FLAGS[k].perUser ? "Not applicable" : mine.length === 0 ? "None" : `${mine.filter((o) => o.enabled).length} on, ${mine.filter((o) => !o.enabled).length} off`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="section-title mb-4">Set for one account</h2>
        <FlagForm flags={FLAG_KEYS.filter((k) => FLAGS[k].perUser).map((k) => ({ key: k, label: FLAGS[k].label }))} />
      </section>

      <section>
        <h2 className="section-title mb-4">Per-account overrides ({overrides.length})</h2>
        {overrides.length === 0 ? <p className="card p-8 text-center text-dim">No account has an override. Everyone follows the environment.</p> : (
          <ul className="card divide-y divide-line text-sm">
            {overrides.map((o) => (
              <li key={`${o.userId}-${o.flag}`} className="flex flex-wrap items-center gap-3 p-4">
                <Link href={`/@${o.user.profile?.username}`} className="font-medium hover:underline">@{o.user.profile?.username}</Link>
                <span>{FLAGS[o.flag as FlagKey]?.label ?? o.flag}</span>
                <span className={`badge ${o.enabled ? "text-ok" : "text-danger"}`}>{o.enabled ? "On" : "Off"}</span>
                <span className="text-xs text-dim">set {timeAgo(o.createdAt)}</span>
                <form action={adminClearFlag.bind(null, o.userId, o.flag)} className="ml-auto"><SubmitButton className="btn btn-sm">Clear</SubmitButton></form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
