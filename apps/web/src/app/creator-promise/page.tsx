// DRAFT — must be reviewed by a lawyer before public launch.
// The short version shown on the publish screen is PROMISE_SHORT in lib/promise.ts; keep the two in step.
import Link from "next/link";
import { BRAND } from "@apollo/config";
import { LegalPage, metaFor } from "@/components/Legal";
import { PROMISE_SHORT } from "@/lib/promise";

export const metadata = metaFor("creator-promise");

export default function CreatorPromise() {
  const S = BRAND.short;
  return (
    <LegalPage doc="creator-promise" intro={<><strong>The promise in one paragraph.</strong> {PROMISE_SHORT}</>}>
      <h2>A published world is a promise</h2>
      <p>When you publish a prompt here it becomes permanent: nobody can edit it, not you and not us. We hold ourselves to the same standard. What we say here about credit is meant to be as fixed as your prompt. The reasoning is written down in our <Link href="/principles">principles</Link>.</p>

      <h2>What we promise</h2>
      <ol>
        <li><strong>You keep ownership.</strong> Your prompt is yours. The license you give us is non-exclusive, so you can use your world anywhere else.</li>
        <li><strong>Permanent, visible credit.</strong> If {S} builds a simulation from a prompt you published, your name (the display name and handle on your account, or another name you ask us to use) appears in that simulation, where people who enter it can see it, for as long as the simulation exists.</li>
        <li><strong>The remix chain is credited too.</strong> If the prompt we build from is a remix, the creators of the prompts it was remixed from are credited alongside its author, in order, back to the original.</li>
        <li><strong>Credit follows the published record.</strong> Who is credited is decided by the published, unedited prompt and its recorded remix links, not by anyone&apos;s later say-so.</li>
        <li><strong>You can decline.</strong> If you would rather not be named, tell us and we will remove your name.</li>
      </ol>

      <h2>What this does not promise</h2>
      <ul>
        <li>It is not a promise that any particular prompt will be built. Likes and &quot;notify me&quot; counts help us choose, but the choice is ours.</li>
        <li>A simulation built from your prompt will be an adaptation. It may differ from what you wrote.</li>
        <li>Credit is not ownership of the simulation or of {S}&apos;s software.</li>
      </ul>

      <h2 id="revenue-share">Revenue share</h2>
      <div className="card border-dashed border-sun/50 p-5">
        <p style={{ marginTop: 0 }}><strong>Placeholder: terms to be added.</strong> We intend to set out here whether and how creators share in revenue from simulations built from their prompts. No terms have been decided, and nothing on this page should be read as a promise of payment. When terms exist they will be published here as a new version of this document, and you will be told.</p>
      </div>

      <h2>If you delete your prompt</h2>
      <p>You can delete a published prompt at any time. If we had already begun developing or had released a simulation from it, that simulation can continue and your credit stays unless you ask us to remove it. See the <Link href="/terms">Terms of Service</Link>, section 4.5.</p>

      <h2>Changes</h2>
      <p>We may add to this promise (for example, revenue share terms). We will not weaken the credit promised for a prompt after it has been published under this version.</p>
    </LegalPage>
  );
}
