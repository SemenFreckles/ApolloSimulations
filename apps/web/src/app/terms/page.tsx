// DRAFT — must be reviewed by a lawyer before public launch.
// This is a plain-English working draft, not legal advice. Placeholders come from LEGAL_ENTITY.
import Link from "next/link";
import { BRAND, COPYRIGHT_STRIKES, LEGAL_ENTITY, MATURE_AGE, MIN_AGE } from "@apollo/config";
import { LegalPage, metaFor } from "@/components/Legal";

export const metadata = metaFor("terms");
const P = ({ children }: { children: React.ReactNode }) => <span className="placeholder">{children}</span>;

export default function Terms() {
  const N = BRAND.name, S = BRAND.short;
  return (
    <LegalPage doc="terms" intro={<>
      <strong>The short version.</strong> You own what you write. By publishing a prompt you let {S} show it, share it, and build it into a simulation, and if we do build it you are credited permanently. Published prompts cannot be edited by anyone, only deleted. Be {MIN_AGE} or older, follow the guidelines, and do not post other people&apos;s worlds as your own.
    </>}>
      <h2>1. Who we are and what this is</h2>
      <p>{N} (the &quot;Service&quot;) is operated by <P>{LEGAL_ENTITY.name}</P> (&quot;{S}&quot;, &quot;we&quot;, &quot;us&quot;). The Service lets people write, publish, discuss and remix {BRAND.items}: written blueprints for a place and a moment that someone would want to live in. These Terms are an agreement between you and us. By creating an account or using the Service you agree to them, to our <Link href="/privacy">Privacy Policy</Link>, our <Link href="/community-guidelines">Community Guidelines</Link>, our <Link href="/copyright">Copyright and DMCA Policy</Link> and the <Link href="/creator-promise">Creator Credit Promise</Link>.</p>

      <h2>2. Who can use the Service</h2>
      <ul>
        <li>You must be at least <strong>{MIN_AGE} years old</strong>. If you are under the age of majority where you live, you need a parent or guardian&apos;s permission.</li>
        <li>Content rated Mature is available only to people aged <strong>{MATURE_AGE} or over</strong>. We ask for your date of birth when you join and ask you to confirm your age before showing Mature content. Giving a false date of birth is a breach of these Terms.</li>
        <li>You may not use the Service if we have previously banned you.</li>
        <li>While the Service is in private beta, an account needs an invitation.</li>
      </ul>

      <h2>3. Your account</h2>
      <p>You are responsible for what happens under your account. Keep your sign-in method secure and tell us at <P>{LEGAL_ENTITY.contactEmail}</P> if you think someone else has access. One person, one account: do not create accounts to get around a ban or to inflate likes, comments or rankings.</p>

      <h2>4. Your content, and what you let us do with it</h2>
      <h3>4.1 You keep ownership</h3>
      <p>You own the prompts, comments and other material you post (&quot;Your Content&quot;). Nothing in these Terms transfers ownership to us.</p>
      <h3>4.2 The license you give us</h3>
      <p>When you <strong>publish</strong> a prompt, you grant {S} a <strong>worldwide, non-exclusive, perpetual, royalty-free license</strong> (with the right to sublicense to those who work with us or on our behalf) to:</p>
      <ul>
        <li>host, store, reproduce, display and distribute the prompt on and through the Service and in promoting it; and</li>
        <li><strong>develop the published prompt into simulations</strong>: to adapt it, build on it and create interactive, audiovisual or other works from it, and to operate, distribute and offer those simulations.</li>
      </ul>
      <p>The license is non-exclusive: you remain free to use, publish and license your prompt anywhere else. The license for a published prompt continues after you delete the prompt or your account to the extent described in section 4.5.</p>
      <p>For drafts, comments, your profile and other material you have not published as a prompt, you grant us only the license we need to operate the Service (to store it and show it where you chose to put it), and it ends when you delete that material.</p>
      <h3>4.3 What we promise in return</h3>
      <p>If {S} builds a simulation from a prompt you published, you will receive permanent, visible credit in that simulation, as set out in the <Link href="/creator-promise">Creator Credit Promise</Link>, which forms part of these Terms.</p>
      <h3>4.4 Published prompts are permanent</h3>
      <p>Once you publish a prompt, its title, summary, text, cover, rating and settings <strong>cannot be edited</strong>, by you or by us. You can delete a prompt you published or turn its comments off. We can remove a prompt that breaks our rules, but we cannot change what it says.</p>
      <h3>4.5 Deleting</h3>
      <p>Deleting a prompt removes it from the Service. If we have already begun developing or have released a simulation from it before you deleted it, the license in 4.2 continues for that simulation and your credit stays in place, unless you ask us to remove your name. Remixes that other people published from your prompt remain theirs and stay up; they will show that the original is no longer available.</p>
      <h3>4.6 Remixes</h3>
      <p>Publishing a prompt lets other members create and publish remixes of it on the Service, which always link to and credit your original. A remix is its author&apos;s own work, built on yours.</p>
      <h3>4.7 Your promises about your content</h3>
      <p>You promise that Your Content is yours to post: that you wrote it or have the rights to it, that it does not infringe anyone&apos;s copyright, trademark, privacy or other rights, and that it follows the <Link href="/community-guidelines">Community Guidelines</Link>. Prompts based on existing franchises are not allowed (see section 5).</p>

      <h2>5. Rules</h2>
      <p>The <Link href="/community-guidelines">Community Guidelines</Link> are part of these Terms. In particular you may not post: sexual content involving minors; content targeting real private individuals; sexual or demeaning content about real people; instructions for real-world harm; hateful content; or prompts based on existing copyrighted franchises. You may not scrape the Service, interfere with it, manipulate rankings, or use automated accounts.</p>

      <h2>6. Moderation and removal</h2>
      <p>Prompts are checked automatically before they are published and may be held for human review. We may remove content or suspend or end accounts that break these Terms. Removal hides content; it never edits it. Where we reasonably can, we tell you what we did and why.</p>

      <h2>7. Copyright complaints</h2>
      <p>We respond to notices of claimed infringement under the U.S. Digital Millennium Copyright Act as described in our <Link href="/copyright">Copyright and DMCA Policy</Link>. Accounts that receive {COPYRIGHT_STRIKES} upheld notices are terminated.</p>

      <h2>8. Our content and the Service</h2>
      <p>The Service itself (its software, design and branding) belongs to us or our licensors. We give you a personal, revocable, non-transferable permission to use it as intended. &quot;Help me expand this&quot; and similar tools use AI to suggest text; suggestions may be inaccurate, and anything you accept into your prompt is your content and your responsibility.</p>

      <h2>9. Ending your use</h2>
      <p>You can delete your account at any time from Settings. We may suspend or end your access if you break these Terms, if we are required to by law, or if we stop offering the Service. Sections 4.2 to 4.5, 10, 11 and 12 continue after your account ends.</p>

      <h2>10. No warranty</h2>
      <p>The Service is provided &quot;as is&quot; and &quot;as available&quot;. To the fullest extent the law allows, we disclaim all warranties, express or implied, including that the Service will be uninterrupted, secure or free of errors, or that any prompt will be developed into a simulation.</p>

      <h2>11. Limit of liability</h2>
      <p>To the fullest extent the law allows, {S} will not be liable for indirect, incidental, special, consequential or punitive damages, or for lost profits, data or goodwill. Our total liability for any claim about the Service is limited to the greater of the amount you paid us in the twelve months before the claim and <P>[amount to be set by counsel]</P>. Some places do not allow these limits, so some of them may not apply to you.</p>

      <h2>12. Disputes and governing law</h2>
      <p>These Terms are governed by the laws of <P>{LEGAL_ENTITY.jurisdiction}</P>, without regard to its conflict-of-laws rules. <P>[Venue, arbitration and class-action terms to be decided by counsel]</P></p>

      <h2>13. Changes to these Terms</h2>
      <p>We may update these Terms. When a change affects your rights we will publish a new version, and you will be asked to accept it the next time you sign in before you can continue. We keep a record of which version you accepted and when. If you do not agree to a new version, you can delete your account.</p>

      <h2>14. Contact</h2>
      <p>Questions about these Terms: <P>{LEGAL_ENTITY.contactEmail}</P>.</p>
    </LegalPage>
  );
}
