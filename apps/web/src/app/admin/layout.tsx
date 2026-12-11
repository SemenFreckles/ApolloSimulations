import Link from "next/link";
import { admin2faPassed, admin2faSkipped } from "@/lib/admin2fa";
import { requireAdminRole } from "@/lib/session";

export const metadata = { robots: { index: false } };

const SECTIONS = [
  ["/admin", "Overview"], ["/admin/moderation", "Reports"], ["/admin/prompts", "Prompts, copyright, DMCA"], ["/admin/feedback", "Feedback"],
  ["/admin/invites", "Invites"], ["/admin/waitlist", "Waitlist"], ["/admin/demand", "Demand"], ["/admin/flags", "Feature flags"], ["/admin/2fa", "Two-step sign-in"],
] as const;

/**
 * The admin area. This layout only draws the navigation; each page (and each admin action)
 * enforces the admin role and two-step sign-in itself through requireAdmin.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminRole();
  const open = admin2faSkipped() || (await admin2faPassed(admin));
  return (
    <div>
      {open && (
        <nav aria-label="Admin sections" className="mx-auto mb-8 flex max-w-5xl flex-wrap gap-x-1 gap-y-1 border-b border-line pb-3 text-sm">
          {SECTIONS.map(([href, label]) => <Link key={href} href={href} className="rounded-full px-3 py-1.5 text-dim hover:bg-raised hover:text-ink">{label}</Link>)}
        </nav>
      )}
      {children}
    </div>
  );
}
