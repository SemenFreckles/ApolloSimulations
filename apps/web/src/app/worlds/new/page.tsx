import { createDraft } from "@/app/worlds/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { requireViewer } from "@/lib/session";

export const metadata = { title: "Write a world" };

export default async function NewWorldPage() {
  await requireViewer();
  return (
    <div className="mx-auto max-w-2xl py-8 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Write a world</h1>
      <p className="mx-auto mt-4 max-w-xl text-dim">
        A simulation prompt is a blueprint for a place and a moment: where it is, when it is, what daily life is like, what it looks and sounds and smells like, and what the rules are. Write it as if someone will build exactly what you describe.
      </p>
      <p className="mx-auto mt-3 max-w-xl text-sm text-dim">Your draft is private and saves as you type. Nothing is public until you publish, and once you publish it is permanent.</p>
      <form action={createDraft} className="mt-8"><SubmitButton pendingText="Opening...">Start a blank draft</SubmitButton></form>
    </div>
  );
}
