import { exportAccount, prisma } from "@apollo/db";
import { rateLimit } from "@apollo/infra";
import { getViewer } from "@/lib/session";
import { track } from "@/lib/analytics";

/**
 * The signed-in person's own data as one JSON file: account details, profile, published
 * prompts, drafts, comments, likes, follows, requests, feedback messages and email preferences. Available during the deletion
 * grace period too.
 */
export async function GET() {
  const viewer = await getViewer();
  if (!viewer) return new Response("Sign in to download your data.", { status: 401 });
  if (!(await rateLimit(`export:${viewer.id}`, 10, 3600))) return new Response("Too many downloads in the last hour. Try again later.", { status: 429 });
  const data = await exportAccount(prisma, viewer.id);
  if (!data) return new Response("Not found", { status: 404 });
  await track("data_exported", { userId: viewer.id });
  return new Response(JSON.stringify(data, null, 2) + "\n", {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${viewer.profile.username}-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
